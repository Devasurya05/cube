import { isSolved, invertAlg, parseAlg, validateAttempt, type Move } from 'cube-engine';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAttempt,
  getAttemptsForSession,
  getInProgressAttempts,
} from '../persistence/attemptsRepo';
import { _resetDbForTests } from '../persistence/db';
import { useSessionStore } from '../sessions/sessionStore';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import {
  getCurrentAttemptEvents,
  _resetTimerModuleStateForTests,
  useTimerStore,
} from './timerStore';

const SESSION_ID = 'test-session';

let clock = 0;
function setClock(ms: number): void {
  clock = ms;
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
  localStorage.clear();

  clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(Date, 'now').mockImplementation(() => clock);

  useCubeStore.getState().reset();
  useSettingsStore.setState({ inputSuppressed: false, inspectionEnabled: true });
  useSessionStore.setState({
    sessions: [],
    currentSessionId: SESSION_ID,
    results: [],
    ready: true,
  });
  _resetTimerModuleStateForTests();
  useTimerStore.setState({ phase: 'idle', scrambleAlg: null, lastResult: null });
});

function armAndRelease(inspectionElapsedMs: number): void {
  useTimerStore.getState().beginHold(); // idle -> inspecting
  setClock(clock + 300);
  useTimerStore.getState().holdThresholdReached(); // inspecting -> armed
  setClock(clock + Math.max(0, inspectionElapsedMs - 300));
  useTimerStore.getState().releaseHold(); // armed -> running
}

describe('useTimerStore.beginHold', () => {
  it('creates ATTEMPT_CREATED + INSPECTION_STARTED, scrambles the cube, and suppresses input', () => {
    useTimerStore.getState().beginHold();

    expect(useTimerStore.getState().phase).toBe('inspecting');
    expect(useTimerStore.getState().scrambleAlg).toEqual(expect.stringMatching(/\S/));
    expect(useSettingsStore.getState().inputSuppressed).toBe(true);
    expect(isSolved(useCubeStore.getState().cubeState)).toBe(false);

    const events = getCurrentAttemptEvents();
    expect(events.map((e) => e.type)).toEqual(['ATTEMPT_CREATED', 'INSPECTION_STARTED']);
    expect(events[0]!.t).toBe(0);
  });

  it('skips INSPECTION_STARTED when the inspection preference is off', () => {
    useSettingsStore.setState({ inspectionEnabled: false });
    useTimerStore.getState().beginHold();
    expect(getCurrentAttemptEvents().map((e) => e.type)).toEqual(['ATTEMPT_CREATED']);
  });

  it('a second hold while already inspecting does not create a duplicate attempt', () => {
    useTimerStore.getState().beginHold();
    const firstEvents = getCurrentAttemptEvents();
    useTimerStore.getState().beginHold();
    expect(getCurrentAttemptEvents()).toEqual(firstEvents);
    expect(useTimerStore.getState().phase).toBe('inspecting');
  });

  it('is a no-op while running', () => {
    armAndRelease(1_000);
    const before = getCurrentAttemptEvents();
    useTimerStore.getState().beginHold();
    expect(useTimerStore.getState().phase).toBe('running');
    expect(getCurrentAttemptEvents()).toEqual(before);
  });
});

describe('useTimerStore hold -> armed -> release', () => {
  it('releasing before the 300ms threshold cancels the arm and stays inspecting', () => {
    useTimerStore.getState().beginHold();
    setClock(clock + 100); // under the threshold
    useTimerStore.getState().releaseHold();
    expect(useTimerStore.getState().phase).toBe('inspecting');
    expect(getCurrentAttemptEvents().some((e) => e.type === 'TIMER_STARTED')).toBe(false);
  });

  it('a full arm/release cycle fires TIMER_STARTED, re-enables input, and checkpoints an in-progress attempt', async () => {
    armAndRelease(1_000);
    expect(useTimerStore.getState().phase).toBe('running');
    expect(useSettingsStore.getState().inputSuppressed).toBe(false);

    expect(getCurrentAttemptEvents().map((e) => e.type)).toEqual([
      'ATTEMPT_CREATED',
      'INSPECTION_STARTED',
      'TIMER_STARTED',
    ]);

    await vi.waitFor(async () => {
      const inProgress = await getInProgressAttempts();
      expect(inProgress).toHaveLength(1);
      expect(inProgress[0]!.sessionId).toBe(SESSION_ID);
    });
  });

  it('no penalty when the release happens within the 15s inspection window', () => {
    armAndRelease(10_000);
    expect(getCurrentAttemptEvents().some((e) => e.type === 'PENALTY_APPLIED')).toBe(false);
  });

  it('applies a +2 PENALTY_APPLIED when inspection runs 15-17s over', () => {
    armAndRelease(16_000);
    const penaltyEvent = getCurrentAttemptEvents().find((e) => e.type === 'PENALTY_APPLIED');
    expect(penaltyEvent).toBeDefined();
    expect((penaltyEvent as { payload: { kind: string; reason: string } }).payload).toEqual({
      kind: '+2',
      reason: 'inspection-overrun',
    });
  });

  it('applies a DNF PENALTY_APPLIED when inspection runs over 17s', () => {
    armAndRelease(20_000);
    const penaltyEvent = getCurrentAttemptEvents().find((e) => e.type === 'PENALTY_APPLIED');
    expect((penaltyEvent as { payload: { kind: string } }).payload.kind).toBe('DNF');
  });

  it('applies no penalty at all when inspection is disabled, however long the hold takes', () => {
    useSettingsStore.setState({ inspectionEnabled: false });
    armAndRelease(30_000);
    expect(getCurrentAttemptEvents().some((e) => e.type === 'PENALTY_APPLIED')).toBe(false);
  });
});

describe('useTimerStore move recording while running', () => {
  it('records cube moves dispatched during running as MOVE events, in order', () => {
    armAndRelease(1_000);
    const before = getCurrentAttemptEvents().length;

    const [rMove, uPrimeMove] = parseAlg("R U'") as [Move, Move];
    useCubeStore.getState().dispatchMove(rMove);
    useCubeStore.getState().dispatchMove(uPrimeMove);

    const moveEvents = getCurrentAttemptEvents().slice(before);
    expect(moveEvents.map((e) => e.type)).toEqual(['MOVE', 'MOVE']);
    expect(moveEvents.map((e) => (e as { payload: { move: string } }).payload.move)).toEqual([
      'R',
      "U'",
    ]);
  });

  it('re-persists the in-progress checkpoint after every move, so a crash mid-solve does not lose move history (Foundation Completion Pass)', async () => {
    armAndRelease(1_000);

    const [rMove] = parseAlg('R') as [Move];
    useCubeStore.getState().dispatchMove(rMove);

    // The checkpoint write is fire-and-forget (void putAttempt(...)), so
    // wait for it to land rather than asserting synchronously.
    await vi.waitFor(async () => {
      const [inProgress] = await getInProgressAttempts();
      expect(inProgress?.events.map((e) => e.type)).toEqual([
        'ATTEMPT_CREATED',
        'INSPECTION_STARTED',
        'TIMER_STARTED',
        'MOVE',
      ]);
    });

    const [uPrimeMove] = parseAlg("U'") as [Move];
    useCubeStore.getState().dispatchMove(uPrimeMove);

    await vi.waitFor(async () => {
      const [inProgress] = await getInProgressAttempts();
      expect(inProgress?.events.map((e) => e.type)).toEqual([
        'ATTEMPT_CREATED',
        'INSPECTION_STARTED',
        'TIMER_STARTED',
        'MOVE',
        'MOVE',
      ]);
    });

    const [inProgress] = await getInProgressAttempts();
    expect(inProgress!.status).toBe('in-progress');
    // A crash right now would recover exactly this record — confirms the
    // real end-to-end property, not just that a write happened.
    const recovered = await getAttempt(inProgress!.id);
    expect(recovered!.events.filter((e) => e.type === 'MOVE')).toHaveLength(2);
  });
});

describe('useTimerStore.stopTimer', () => {
  it('is a no-op outside the running phase', () => {
    useTimerStore.getState().stopTimer();
    expect(useTimerStore.getState().phase).toBe('idle');
  });

  it('finalizes a solved attempt as OK, persists it, and records it on the session', async () => {
    armAndRelease(1_000);
    const scrambleAlg = useTimerStore.getState().scrambleAlg!;
    const inverse = invertAlg(parseAlg(scrambleAlg));
    useCubeStore.getState().dispatchAlg(inverse);

    setClock(clock + 5_000);
    const attemptEventId = getCurrentAttemptEvents()[0]!.id;
    useTimerStore.getState().stopTimer();

    expect(useTimerStore.getState().phase).toBe('stopped');
    expect(useTimerStore.getState().lastResult).toEqual({
      timeMs: 5_000,
      penalty: 'OK',
      resultMs: 5_000,
    });

    await vi.waitFor(() => {
      expect(useSessionStore.getState().results).toHaveLength(1);
    });
    expect(useSessionStore.getState().results[0]!.status).toBe('completed');
    expect(useSessionStore.getState().results[0]!.penalty).toBe('OK');
    expect(useSessionStore.getState().results[0]!.events[0]!.id).toBe(attemptEventId);
  });

  it('a completed attempt read back from IndexedDB passes validateAttempt (ROADMAP.md Phase 4: "on read-back")', async () => {
    armAndRelease(1_000);
    const scrambleAlg = useTimerStore.getState().scrambleAlg!;
    const inverse = invertAlg(parseAlg(scrambleAlg));
    useCubeStore.getState().dispatchAlg(inverse);
    setClock(clock + 5_000);
    useTimerStore.getState().stopTimer();

    await vi.waitFor(async () => {
      const stored = await getAttemptsForSession(SESSION_ID);
      expect(stored).toHaveLength(1);
    });
    const [stored] = await getAttemptsForSession(SESSION_ID);
    const result = validateAttempt({ events: stored!.events });
    expect(result).toEqual({ valid: true, elapsedMs: 5_000 });
  });

  it('finalizes an unsolved attempt as DNF with no resultMs', async () => {
    armAndRelease(1_000);
    setClock(clock + 3_000);
    useTimerStore.getState().stopTimer(); // cube never solved

    expect(useTimerStore.getState().lastResult).toEqual({
      timeMs: 3_000,
      penalty: 'DNF',
      resultMs: null,
    });
    await vi.waitFor(() => {
      expect(useSessionStore.getState().results).toHaveLength(1);
    });
    expect(useSessionStore.getState().results[0]!.penalty).toBe('DNF');
  });

  it('a stopped attempt is followed by beginHold starting a brand new one', async () => {
    armAndRelease(1_000);
    setClock(clock + 2_000);
    useTimerStore.getState().stopTimer();
    await vi.waitFor(() => {
      expect(useSessionStore.getState().results).toHaveLength(1);
    });

    useTimerStore.getState().beginHold();
    expect(useTimerStore.getState().phase).toBe('inspecting');
    expect(getCurrentAttemptEvents()[0]!.type).toBe('ATTEMPT_CREATED');
  });
});

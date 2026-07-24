import { create } from 'zustand';
import {
  formatAlg,
  generateScramble,
  isSolved,
  validateAttempt,
  GRAMMAR_VERSION,
  type AnyAttemptEvent,
} from 'cube-engine';
import { putAttempt } from '../persistence/attemptsRepo';
import type { Penalty, StoredAttempt } from '../persistence/db';
import { useSessionStore } from '../sessions/sessionStore';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { computeInspectionPenalty } from './inspectionPenalty';
import { nextPhase, type TimerPhase } from './timerPhase';

export interface TimerResult {
  readonly timeMs: number;
  readonly penalty: Penalty;
  readonly resultMs: number | null;
}

interface TimerStoreState {
  readonly phase: TimerPhase;
  readonly scrambleAlg: string | null;
  readonly lastResult: TimerResult | null;
  /** Keydown on the arm key (from idle/stopped/inspecting): begins a new attempt if none is in progress. */
  beginHold: () => void;
  /** The arm key has now been held continuously for >= 300ms. */
  holdThresholdReached: () => void;
  /** Arm-key keyup: starts the solve if armed, otherwise cancels the pending hold. */
  releaseHold: () => void;
  /** A dedicated stop key (Space/Enter/Escape) while running. */
  stopTimer: () => void;
}

// Current-attempt bookkeeping deliberately lives outside reactive zustand
// state: nothing renders from the raw event log directly (Timer.tsx only
// needs phase/scrambleAlg/lastResult, all of which *are* reactive state
// below), so keeping it here avoids re-render churn on every MOVE event —
// mirrors scene/useStickerSwipeGesture.ts's non-reactive gesture bookkeeping.
let attemptId: string | null = null;
let attemptSessionId: string | null = null;
let attemptEvents: AnyAttemptEvent[] = [];
let attemptStartPerf: number | null = null; // performance.now() at ATTEMPT_CREATED — the t=0 reference (ARCHITECTURE.md §4.1)
let attemptCreatedAtWallClock: number | null = null; // Date.now() at ATTEMPT_CREATED, for StoredAttempt.createdAt display/sorting
let inspectionStartT: number | null = null;
let moveLogUnsubscribe: (() => void) | null = null;

function elapsedT(): number {
  if (attemptStartPerf === null) return 0;
  return Math.round(performance.now() - attemptStartPerf);
}

function newEventId(): string {
  return crypto.randomUUID();
}

function derivePenalty(events: readonly AnyAttemptEvent[], solved: boolean): Penalty {
  // A stop before the cube is actually solved is a DNF regardless of
  // inspection timing — WCA treats "didn't finish" and "took too long to
  // start" as the same outcome category, and the closed PENALTY_APPLIED
  // reason enum (ARCHITECTURE.md §4.1) has no slot for "unsolved", so this
  // is derived here rather than modeled as another event type.
  if (!solved) return 'DNF';
  if (events.some((e) => e.type === 'PENALTY_APPLIED' && e.payload.kind === 'DNF')) return 'DNF';
  if (events.some((e) => e.type === 'PENALTY_APPLIED' && e.payload.kind === '+2')) return '+2';
  return 'OK';
}

function startRecordingMoves(fromSeq: number): void {
  let lastRecordedSeq = fromSeq - 1;
  moveLogUnsubscribe = useCubeStore.subscribe((state) => {
    for (const entry of state.moveLog) {
      if (entry.seq <= lastRecordedSeq) continue;
      lastRecordedSeq = entry.seq;
      attemptEvents.push({
        id: newEventId(),
        type: 'MOVE',
        t: elapsedT(),
        payload: { move: formatAlg([entry.move]) },
      });
    }
  });
}

function stopRecordingMoves(): void {
  moveLogUnsubscribe?.();
  moveLogUnsubscribe = null;
}

export const useTimerStore = create<TimerStoreState>((set, get) => ({
  phase: 'idle',
  scrambleAlg: null,
  lastResult: null,

  beginHold: () => {
    const phase = get().phase;
    if (phase !== 'idle' && phase !== 'stopped' && phase !== 'inspecting') return;

    let scrambleAlg = get().scrambleAlg;

    if (phase === 'idle' || phase === 'stopped') {
      const sessionId = useSessionStore.getState().currentSessionId;
      const seed = Date.now();
      const scrambleMoves = generateScramble({ type: 'random-move', seed });
      scrambleAlg = formatAlg(scrambleMoves);

      attemptId = crypto.randomUUID();
      attemptSessionId = sessionId;
      attemptStartPerf = performance.now();
      attemptCreatedAtWallClock = Date.now();
      attemptEvents = [
        {
          id: newEventId(),
          type: 'ATTEMPT_CREATED',
          t: 0,
          payload: {
            scramble: { alg: scrambleAlg, seed, source: 'client' },
            engineVersion: String(GRAMMAR_VERSION),
          },
        },
      ];

      useCubeStore.getState().reset();
      useCubeStore.getState().dispatchAlg(scrambleMoves);

      if (useSettingsStore.getState().inspectionEnabled) {
        inspectionStartT = elapsedT();
        attemptEvents.push({
          id: newEventId(),
          type: 'INSPECTION_STARTED',
          t: inspectionStartT,
          payload: {},
        });
      } else {
        inspectionStartT = null;
      }

      // No MOVE event may occur before TIMER_STARTED (ARCHITECTURE.md §4.1)
      // — suppress cube-move dispatch across every input method until the
      // solve actually begins.
      useSettingsStore.getState().setInputSuppressed(true);
    }

    set({ phase: nextPhase(phase, { type: 'HOLD_START' }), scrambleAlg });
  },

  holdThresholdReached: () => {
    set((s) => ({ phase: nextPhase(s.phase, { type: 'HOLD_THRESHOLD_REACHED' }) }));
  },

  releaseHold: () => {
    const phase = get().phase;
    const next = nextPhase(phase, { type: 'RELEASE' });
    if (next !== 'running') {
      set({ phase: next });
      return;
    }

    const t = elapsedT();
    attemptEvents.push({ id: newEventId(), type: 'TIMER_STARTED', t, payload: {} });

    if (inspectionStartT !== null) {
      const penalty = computeInspectionPenalty(t - inspectionStartT);
      if (penalty !== null) {
        attemptEvents.push({
          id: newEventId(),
          type: 'PENALTY_APPLIED',
          t,
          payload: { kind: penalty, reason: 'inspection-overrun' },
        });
      }
    }

    useSettingsStore.getState().setInputSuppressed(false);

    if (attemptId && attemptSessionId && attemptCreatedAtWallClock !== null) {
      // Persist an in-progress checkpoint now, so a crash/reload mid-solve
      // is recoverable as ATTEMPT_ABORTED (timer/attemptRecovery.ts)
      // instead of vanishing or surfacing as a phantom result.
      void putAttempt({
        id: attemptId,
        sessionId: attemptSessionId,
        events: [...attemptEvents],
        createdAt: attemptCreatedAtWallClock,
        status: 'in-progress',
        timeMs: null,
        penalty: 'OK',
        resultMs: null,
      });
    }

    startRecordingMoves(useCubeStore.getState().nextSeq);
    set({ phase: next });
  },

  stopTimer: () => {
    const phase = get().phase;
    const next = nextPhase(phase, { type: 'STOP_KEY' });
    if (next === phase) return;

    const t = elapsedT();
    attemptEvents.push({ id: newEventId(), type: 'TIMER_STOPPED', t, payload: {} });
    stopRecordingMoves();

    const started = attemptEvents.find((e) => e.type === 'TIMER_STARTED')!;
    const timeMs = t - started.t;
    const solved = isSolved(useCubeStore.getState().cubeState);
    const penalty = derivePenalty(attemptEvents, solved);
    const resultMs = penalty === 'DNF' ? null : penalty === '+2' ? timeMs + 2_000 : timeMs;

    const attempt: StoredAttempt = {
      id: attemptId!,
      sessionId: attemptSessionId!,
      events: [...attemptEvents],
      createdAt: attemptCreatedAtWallClock!,
      status: 'completed',
      timeMs,
      penalty,
      resultMs,
    };

    // A structural-validity anomaly here would mean a real bug in this
    // store's own bookkeeping (malformed moves, bad t ordering, a
    // scramble/seed mismatch) — everything except "not solved" (already
    // handled by derivePenalty above) should be unreachable in correct
    // code, so surface it loudly rather than silently store bad data.
    const validation = validateAttempt({ events: attempt.events });
    if (!validation.valid && validation.reason !== 'final state is not solved') {
      console.error('SolveAttempt failed structural validation:', validation.reason, attempt);
    }

    void putAttempt(attempt).then(() => {
      useSessionStore.getState().recordResult(attempt);
    });

    set({ phase: next, lastResult: { timeMs, penalty, resultMs } });

    attemptId = null;
    attemptSessionId = null;
    inspectionStartT = null;
  },
}));

/** Read-only snapshot of the current attempt's event log so far — for tests/debugging. Empty when no attempt is in progress. */
export function getCurrentAttemptEvents(): readonly AnyAttemptEvent[] {
  return [...attemptEvents];
}

/** Live elapsed ms since ATTEMPT_CREATED (t=0), for Timer.tsx's per-frame ticking display via timer/timerDisplay.ts. Deliberately not reactive store state — it changes every frame and nothing else needs to observe it. 0 when no attempt is in progress. */
export function getElapsedT(): number {
  return elapsedT();
}

/** Test-only: clears all module-private attempt bookkeeping (does not touch useTimerStore's reactive state — reset that separately via setState). */
export function _resetTimerModuleStateForTests(): void {
  attemptId = null;
  attemptSessionId = null;
  attemptEvents = [];
  attemptStartPerf = null;
  attemptCreatedAtWallClock = null;
  inspectionStartT = null;
  stopRecordingMoves();
}

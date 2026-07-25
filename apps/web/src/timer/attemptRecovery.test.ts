import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { getAttempt, putAttempt } from '../persistence/attemptsRepo';
import { _resetDbForTests, type StoredAttempt } from '../persistence/db';
import { recoverAbortedAttempts } from './attemptRecovery';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
});

function attempt(overrides: Partial<StoredAttempt> = {}): StoredAttempt {
  return {
    id: 'a1',
    sessionId: 's1',
    events: [
      {
        id: 'e1',
        type: 'ATTEMPT_CREATED',
        t: 0,
        payload: { scramble: { alg: 'R', seed: 1, source: 'client' }, engineVersion: '1' },
      },
      { id: 'e2', type: 'TIMER_STARTED', t: 1_000, payload: {} },
    ],
    createdAt: 5_000,
    status: 'in-progress',
    timeMs: null,
    penalty: 'OK',
    resultMs: null,
    ...overrides,
  };
}

describe('recoverAbortedAttempts', () => {
  it('does nothing and returns 0 when there is nothing in progress', async () => {
    await putAttempt(attempt({ id: 'done', status: 'completed', timeMs: 5000, resultMs: 5000 }));
    const count = await recoverAbortedAttempts();
    expect(count).toBe(0);
    expect((await getAttempt('done'))!.status).toBe('completed');
  });

  it('finalizes an in-progress attempt as aborted, appending ATTEMPT_ABORTED without touching prior events', async () => {
    await putAttempt(attempt({ id: 'live' }));
    const count = await recoverAbortedAttempts();
    expect(count).toBe(1);

    const recovered = await getAttempt('live');
    expect(recovered!.status).toBe('aborted');
    expect(recovered!.events.map((e) => e.type)).toEqual([
      'ATTEMPT_CREATED',
      'TIMER_STARTED',
      'ATTEMPT_ABORTED',
    ]);
    // The prior two events are byte-for-byte untouched (append-only, ARCHITECTURE.md §4.1).
    expect(recovered!.events[0]).toEqual(attempt().events[0]);
    expect(recovered!.events[1]).toEqual(attempt().events[1]);
  });

  it('recovers multiple in-progress attempts across sessions and leaves completed ones alone', async () => {
    await putAttempt(attempt({ id: 'live-1', sessionId: 's1' }));
    await putAttempt(attempt({ id: 'live-2', sessionId: 's2' }));
    await putAttempt(attempt({ id: 'done', status: 'completed', timeMs: 8000, resultMs: 8000 }));

    const count = await recoverAbortedAttempts();
    expect(count).toBe(2);
    expect((await getAttempt('live-1'))!.status).toBe('aborted');
    expect((await getAttempt('live-2'))!.status).toBe('aborted');
    expect((await getAttempt('done'))!.status).toBe('completed');
  });

  it('uses t=0 for the abort event when the in-progress attempt somehow has no events', async () => {
    await putAttempt(attempt({ id: 'empty', events: [] }));
    await recoverAbortedAttempts();
    const recovered = await getAttempt('empty');
    expect(recovered!.events).toEqual([expect.objectContaining({ type: 'ATTEMPT_ABORTED', t: 0 })]);
  });

  it('preserves move history made before the crash (Foundation Completion Pass — timerStore now re-checkpoints after every move, not just at TIMER_STARTED)', async () => {
    await putAttempt(
      attempt({
        id: 'mid-solve',
        events: [
          ...attempt().events,
          { id: 'e3', type: 'MOVE', t: 1_200, payload: { move: 'R' } },
          { id: 'e4', type: 'MOVE', t: 1_450, payload: { move: "U'" } },
        ],
      }),
    );
    await recoverAbortedAttempts();
    const recovered = await getAttempt('mid-solve');
    expect(recovered!.status).toBe('aborted');
    expect(recovered!.events.map((e) => e.type)).toEqual([
      'ATTEMPT_CREATED',
      'TIMER_STARTED',
      'MOVE',
      'MOVE',
      'ATTEMPT_ABORTED',
    ]);
    expect(recovered!.events.filter((e) => e.type === 'MOVE').map((e) => e.payload)).toEqual([
      { move: 'R' },
      { move: "U'" },
    ]);
  });
});

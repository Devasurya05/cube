import { describe, expect, it } from 'vitest';
import { formatAlg } from './alg.js';
import type { AnyAttemptEvent, SolveAttempt } from './events.js';
import { invertAlg } from './moves.js';
import { generateScramble } from './scramble.js';
import { validateAttempt } from './validateAttempt.js';

const SEED = 123;
const SCRAMBLE_MOVES = generateScramble({ type: 'random-move', seed: SEED, length: 3 });
const SOLUTION_MOVES = invertAlg(SCRAMBLE_MOVES);

function buildValidAttempt(): SolveAttempt {
  const events: AnyAttemptEvent[] = [
    {
      id: 'e0',
      type: 'ATTEMPT_CREATED',
      t: 0,
      payload: {
        scramble: { alg: formatAlg(SCRAMBLE_MOVES), seed: SEED, source: 'client' },
        engineVersion: '0.0.0',
      },
    },
    { id: 'e1', type: 'INSPECTION_STARTED', t: 100, payload: {} },
    { id: 'e2', type: 'TIMER_STARTED', t: 15000, payload: {} },
    ...SOLUTION_MOVES.map((m, i) => ({
      id: `m${i}`,
      type: 'MOVE' as const,
      t: 15100 + i * 100,
      payload: { move: formatAlg([m]) },
    })),
    { id: 'e3', type: 'TIMER_STOPPED', t: 16000, payload: {} },
  ];
  return { events };
}

describe('validateAttempt', () => {
  it('accepts a synthetic valid attempt', () => {
    const result = validateAttempt(buildValidAttempt());
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.elapsedMs).toBe(1000);
    }
  });

  it('rejects a non-solved final state', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.filter((e) => e.type !== 'MOVE'); // drop the solving moves
    const result = validateAttempt({ events });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/not solved/);
  });

  it('rejects non-monotonic t values', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.map((e, i) => (i === 2 ? { ...e, t: 99999 } : e));
    const result = validateAttempt({ events });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/monotonic/);
  });

  it('rejects a sub-500ms solve', () => {
    const attempt = buildValidAttempt();
    // Compress everything from TIMER_STARTED onward into a < 500ms span,
    // keeping t strictly monotonic so this isolates the plausibility check.
    const events = attempt.events.map((e, i) => (i >= 2 ? { ...e, t: 15000 + (i - 2) * 10 } : e));
    const result = validateAttempt({ events });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/plausibility/);
  });

  it('rejects a malformed move', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.map((e) =>
      e.type === 'MOVE' && e.id === 'm0' ? { ...e, payload: { move: 'Rw' } } : e,
    );
    const result = validateAttempt({ events });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/malformed/);
  });

  it('rejects an empty event log', () => {
    expect(validateAttempt({ events: [] })).toEqual({ valid: false, reason: 'empty event log' });
  });

  it('rejects a log that does not start with ATTEMPT_CREATED', () => {
    const attempt = buildValidAttempt();
    const result = validateAttempt({ events: attempt.events.slice(1) });
    expect(result).toEqual({ valid: false, reason: 'first event must be ATTEMPT_CREATED' });
  });

  it('rejects an unparseable scramble algorithm', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.map((e) =>
      e.type === 'ATTEMPT_CREATED'
        ? { ...e, payload: { ...e.payload, scramble: { ...e.payload.scramble, alg: 'Rw' } } }
        : e,
    );
    const result = validateAttempt({ events });
    expect(result).toEqual({ valid: false, reason: 'scramble algorithm does not parse' });
  });

  it('rejects an attempt that was aborted', () => {
    const attempt = buildValidAttempt();
    const events = [
      ...attempt.events,
      { id: 'x', type: 'ATTEMPT_ABORTED' as const, t: 99999, payload: {} },
    ];
    const result = validateAttempt({ events });
    expect(result).toEqual({ valid: false, reason: 'attempt was aborted' });
  });

  it('rejects a log missing TIMER_STARTED/TIMER_STOPPED', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.filter((e) => e.type !== 'TIMER_STARTED');
    const result = validateAttempt({ events });
    expect(result).toEqual({ valid: false, reason: 'missing TIMER_STARTED or TIMER_STOPPED' });
  });

  it('rejects TIMER_STOPPED occurring before TIMER_STARTED (by array position)', () => {
    const events: AnyAttemptEvent[] = [
      {
        id: 'e0',
        type: 'ATTEMPT_CREATED',
        t: 0,
        payload: {
          scramble: { alg: formatAlg(SCRAMBLE_MOVES), seed: SEED, source: 'client' },
          engineVersion: '0.0.0',
        },
      },
      { id: 'e3', type: 'TIMER_STOPPED', t: 100, payload: {} },
      { id: 'e2', type: 'TIMER_STARTED', t: 200, payload: {} },
    ];
    const result = validateAttempt({ events });
    expect(result).toEqual({ valid: false, reason: 'TIMER_STOPPED occurs before TIMER_STARTED' });
  });

  it('rejects a MOVE event occurring before TIMER_STARTED (by array position)', () => {
    const events: AnyAttemptEvent[] = [
      {
        id: 'e0',
        type: 'ATTEMPT_CREATED',
        t: 0,
        payload: {
          scramble: { alg: formatAlg(SCRAMBLE_MOVES), seed: SEED, source: 'client' },
          engineVersion: '0.0.0',
        },
      },
      { id: 'm0', type: 'MOVE', t: 50, payload: { move: formatAlg([SOLUTION_MOVES[0]!]) } },
      { id: 'e2', type: 'TIMER_STARTED', t: 100, payload: {} },
      { id: 'e3', type: 'TIMER_STOPPED', t: 1000, payload: {} },
    ];
    const result = validateAttempt({ events });
    expect(result).toEqual({ valid: false, reason: 'a MOVE event occurs before TIMER_STARTED' });
  });

  it('rejects a MOVE event whose payload is not exactly one move', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.map((e) =>
      e.type === 'MOVE' && e.id === 'm0' ? { ...e, payload: { move: 'U R' } } : e,
    );
    const result = validateAttempt({ events });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/exactly one move/);
  });

  it('rejects a scramble/seed mismatch', () => {
    const attempt = buildValidAttempt();
    const events = attempt.events.map((e) =>
      e.type === 'ATTEMPT_CREATED'
        ? { ...e, payload: { ...e.payload, scramble: { ...e.payload.scramble, seed: SEED + 1 } } }
        : e,
    );
    const result = validateAttempt({ events });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/scramble/);
  });
});

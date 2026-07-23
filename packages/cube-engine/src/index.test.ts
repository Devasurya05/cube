import { describe, expect, it } from 'vitest';
import {
  applyAlg,
  cloneState,
  createSolvedState,
  deserialize,
  formatAlg,
  generateScramble,
  invertAlg,
  isSolved,
  parseAlg,
  serialize,
  validateAttempt,
} from './index.js';

describe('public API barrel', () => {
  it('supports a full scramble -> solve -> validate round trip through public exports only', () => {
    const scramble = generateScramble({ type: 'random-move', seed: 99, length: 15 });
    const solved = createSolvedState();
    const scrambled = applyAlg(solved, scramble);
    expect(isSolved(scrambled)).toBe(false);

    const solution = invertAlg(scramble);
    const resolved = applyAlg(scrambled, solution);
    expect(isSolved(resolved)).toBe(true);
    expect(serialize(resolved)).toBe(serialize(solved));
    expect(deserialize(serialize(resolved))).toEqual(cloneState(solved));

    const attempt = {
      events: [
        {
          id: 'a',
          type: 'ATTEMPT_CREATED' as const,
          t: 0,
          payload: {
            scramble: { alg: formatAlg(scramble), seed: 99, source: 'client' as const },
            engineVersion: '0.0.0',
          },
        },
        { id: 'b', type: 'TIMER_STARTED' as const, t: 1000, payload: {} },
        ...solution.map((m, i) => ({
          id: `m${i}`,
          type: 'MOVE' as const,
          t: 1000 + (i + 1) * 10,
          payload: { move: formatAlg([m]) },
        })),
        { id: 'c', type: 'TIMER_STOPPED' as const, t: 2000, payload: {} },
      ],
    };
    const result = validateAttempt(attempt);
    expect(result.valid).toBe(true);
  });

  it('rejects an unparseable algorithm via the public parseAlg', () => {
    expect(() => parseAlg('Rw')).toThrow();
  });
});

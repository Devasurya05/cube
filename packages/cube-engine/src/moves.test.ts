import { describe, expect, it } from 'vitest';
import { serialize } from './facelet.js';
import { applyAlg, applyMove, invertAlg, invertMove } from './moves.js';
import { createSolvedState, isSolved } from './state.js';
import type { Move, MoveBase } from './types.js';

const BASES: MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z'];
const SUFFIXES: Array<Move['suffix']> = [undefined, "'", '2'];

describe('applyMove / invertMove', () => {
  it('applying a move then its inverse is identity, for every move', () => {
    for (const base of BASES) {
      for (const suffix of SUFFIXES) {
        const move: Move = { base, suffix };
        const start = createSolvedState();
        const afterMove = applyMove(start, move);
        const afterInverse = applyMove(afterMove, invertMove(move));
        expect(serialize(afterInverse)).toBe(serialize(start));
      }
    }
  });

  it('any move applied 4 times is identity (2 times for half-turns)', () => {
    for (const base of BASES) {
      let plain = createSolvedState();
      for (let i = 0; i < 4; i++) plain = applyMove(plain, { base, suffix: undefined });
      expect(serialize(plain)).toBe(serialize(createSolvedState()));

      let half = createSolvedState();
      for (let i = 0; i < 2; i++) half = applyMove(half, { base, suffix: '2' });
      expect(serialize(half)).toBe(serialize(createSolvedState()));
    }
  });

  it("suffix ' equals suffix applied 3 times, suffix 2 equals applied twice", () => {
    for (const base of BASES) {
      const solved = createSolvedState();
      const prime = applyMove(solved, { base, suffix: "'" });
      let threeTimes = solved;
      for (let i = 0; i < 3; i++) threeTimes = applyMove(threeTimes, { base, suffix: undefined });
      expect(serialize(prime)).toBe(serialize(threeTimes));

      const two = applyMove(solved, { base, suffix: '2' });
      let twice = solved;
      for (let i = 0; i < 2; i++) twice = applyMove(twice, { base, suffix: undefined });
      expect(serialize(two)).toBe(serialize(twice));
    }
  });

  it('invertMove(invertMove(m)) === m in effect', () => {
    for (const base of BASES) {
      for (const suffix of SUFFIXES) {
        const move: Move = { base, suffix };
        const double = invertMove(invertMove(move));
        const solved = createSolvedState();
        expect(serialize(applyMove(solved, double))).toBe(serialize(applyMove(solved, move)));
      }
    }
  });
});

describe('applyAlg / invertAlg', () => {
  it('applying an alg then its inverse alg is identity', () => {
    const alg: Move[] = [
      { base: 'R', suffix: undefined },
      { base: 'U', suffix: undefined },
      { base: 'R', suffix: "'" },
      { base: 'U', suffix: "'" },
      { base: 'F', suffix: '2' },
    ];
    const start = createSolvedState();
    const scrambled = applyAlg(start, alg);
    const restored = applyAlg(scrambled, invertAlg(alg));
    expect(serialize(restored)).toBe(serialize(start));
  });

  it("the sexy move (R U R' U') has order 6", () => {
    const alg: Move[] = [
      { base: 'R', suffix: undefined },
      { base: 'U', suffix: undefined },
      { base: 'R', suffix: "'" },
      { base: 'U', suffix: "'" },
    ];
    let state = createSolvedState();
    for (let i = 0; i < 6; i++) state = applyAlg(state, alg);
    expect(isSolved(state)).toBe(true);
    // and not solved at any earlier repetition
    state = createSolvedState();
    for (let i = 1; i <= 5; i++) {
      state = applyAlg(state, alg);
      expect(isSolved(state)).toBe(false);
    }
  });
});

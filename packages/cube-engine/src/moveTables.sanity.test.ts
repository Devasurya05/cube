import { describe, expect, it } from 'vitest';
import { serialize } from './facelet.js';
import { applyQuarterTurn } from './moveTables.js';
import { createSolvedState, isSolved } from './state.js';
import type { MoveBase } from './types.js';

const BASES: MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z'];

describe('applyQuarterTurn', () => {
  it('every base move applied 4 times returns to solved', () => {
    for (const base of BASES) {
      let state = createSolvedState();
      for (let i = 0; i < 4; i++) state = applyQuarterTurn(state, base);
      expect(isSolved(state)).toBe(true);
      expect(serialize(state)).toBe(serialize(createSolvedState()));
    }
  });

  it('a single U turn matches the hand-derived corner/edge cycle', () => {
    const state = applyQuarterTurn(createSolvedState(), 'U');
    const f = serialize(state);
    // U face itself stays uniform U.
    expect(f.slice(0, 9)).toBe('UUUUUUUUU');
    // Top row of F (indices 18,19,20) should now show what was on the top
    // row of R (since cycle UBL->UBR->UFR->UFL->UBL means content flows
    // R-top -> F-top for the *facelet colors now visible*, matching the
    // established piece-cycle UFR(piece)->UFL(slot) etc.
    expect(f.slice(18, 21)).toBe('RRR');
    expect(f.slice(9, 12)).toBe('BBB'); // R-top now shows old B-top
    expect(f.slice(45, 48)).toBe('LLL'); // B-top now shows old L-top
    expect(f.slice(36, 39)).toBe('FFF'); // L-top now shows old F-top
  });

  it('a single face turn breaks solved; a single whole-cube rotation does not', () => {
    for (const base of ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S'] as MoveBase[]) {
      expect(isSolved(applyQuarterTurn(createSolvedState(), base))).toBe(false);
    }
    for (const base of ['x', 'y', 'z'] as MoveBase[]) {
      // Whole-cube rotations keep every face uniform — still "solved" per
      // ARCHITECTURE.md §3.4 ("any whole-cube orientation counts as solved").
      expect(isSolved(applyQuarterTurn(createSolvedState(), base))).toBe(true);
    }
  });
});

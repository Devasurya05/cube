import { serialize } from './facelet.js';
import type { CubeState } from './types.js';

export function createSolvedState(): CubeState {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    cc: [0, 1, 2, 3, 4, 5],
  };
}

/**
 * True iff each of the 6 faces is a uniform color. Any whole-cube
 * orientation counts as solved (ARCHITECTURE.md §3.4) — this is why the
 * check is done at the facelet level rather than against raw identity
 * permutation arrays, which would reject a solved-but-rotated cube.
 */
export function isSolved(state: CubeState): boolean {
  const facelets = serialize(state);
  for (let face = 0; face < 6; face++) {
    const segment = facelets.slice(face * 9, face * 9 + 9);
    if (!segment.split('').every((c) => c === segment[0])) {
      return false;
    }
  }
  return true;
}

export function cloneState(state: CubeState): CubeState {
  return {
    cp: [...state.cp],
    co: [...state.co],
    ep: [...state.ep],
    eo: [...state.eo],
    cc: [...state.cc],
  };
}

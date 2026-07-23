import { describe, expect, it } from 'vitest';
import { decodeFacelets, serialize } from './facelet.js';
import { createSolvedState } from './state.js';

describe('facelet encode/decode round-trip', () => {
  it('round-trips the solved state', () => {
    const solved = createSolvedState();
    expect(decodeFacelets(serialize(solved))).toEqual(solved);
  });

  it('round-trips a hand-built twisted/permuted state', () => {
    const state = {
      cp: [1, 0, 2, 3, 4, 5, 6, 7],
      co: [1, 2, 0, 0, 0, 0, 0, 0],
      ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      eo: [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      cc: [0, 1, 2, 3, 4, 5],
    };
    expect(decodeFacelets(serialize(state))).toEqual(state);
  });
});

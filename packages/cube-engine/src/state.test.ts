import { describe, expect, it } from 'vitest';
import { serialize } from './facelet.js';
import { cloneState, createSolvedState, isSolved } from './state.js';

const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

describe('state', () => {
  it('serializes the solved state to the documented facelet string', () => {
    expect(serialize(createSolvedState())).toBe(SOLVED_FACELETS);
  });

  it('reports the solved state as solved', () => {
    expect(isSolved(createSolvedState())).toBe(true);
  });

  it('clones without aliasing the original arrays', () => {
    const original = createSolvedState();
    const clone = cloneState(original);
    expect(clone).toEqual(original);
    expect(clone.cp).not.toBe(original.cp);
    expect(clone.co).not.toBe(original.co);
    expect(clone.ep).not.toBe(original.ep);
    expect(clone.eo).not.toBe(original.eo);
    expect(clone.cc).not.toBe(original.cc);
  });
});

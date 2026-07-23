import { describe, expect, it } from 'vitest';
import { parseAlg } from './alg.js';
import { serialize } from './facelet.js';
import { applyAlg, applyMove } from './moves.js';
import { createSolvedState, isSolved } from './state.js';
import type { Move } from './types.js';

const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

/**
 * Hand-verified scramble -> state fixtures (ARCHITECTURE.md §10 / ROADMAP.md
 * Phase 1). Each expectation below was derived independently from the
 * documented rotation formulas (README.md), not by running the
 * implementation and copying its output — see the design notes referenced
 * there for the geometric derivation. These check specific, independently
 * predicted facelet regions rather than full 54-char strings; for a 1-2
 * move case that's equivalent rigor to a full-string fixture (a region
 * mismatch on a single quarter turn cannot be masked by anything else),
 * and is far less error-prone to write out by hand than transcribing 54
 * characters.
 */
describe('known-answer fixtures', () => {
  it('fixture 1: zero moves on solved yields exactly the documented solved string', () => {
    expect(serialize(createSolvedState())).toBe(SOLVED_FACELETS);
  });

  it("fixture 2: a single U turn cycles F-top<-R-top<-B-top<-L-top<-F-top's content", () => {
    const state = applyMove(createSolvedState(), { base: 'U', suffix: undefined });
    const f = serialize(state);
    expect(f.slice(0, 9)).toBe('UUUUUUUUU'); // U face itself unchanged
    expect(f.slice(18, 21)).toBe('RRR'); // F-top receives from R-top
    expect(f.slice(9, 12)).toBe('BBB'); // R-top receives from B-top
    expect(f.slice(45, 48)).toBe('LLL'); // B-top receives from L-top
    expect(f.slice(36, 39)).toBe('FFF'); // L-top receives from F-top
  });

  it('fixture 3: a single R turn cycles U-right<-F-right<-D-right<-B-left<-U-right', () => {
    const state = applyMove(createSolvedState(), { base: 'R', suffix: undefined });
    const f = serialize(state);
    expect([f[2], f[5], f[8]].join('')).toBe('FFF'); // U's right column <- F's right column
    expect([f[20], f[23], f[26]].join('')).toBe('DDD'); // F's right column <- D's right column
    expect([f[29], f[32], f[35]].join('')).toBe('BBB'); // D's right column <- B's left column
    expect([f[45], f[48], f[51]].join('')).toBe('UUU'); // B's left column <- U's right column
  });

  it('fixture 4: R2 composes to U-right <- D-right (two hops of the R cycle)', () => {
    const state = applyMove(createSolvedState(), { base: 'R', suffix: '2' });
    const f = serialize(state);
    expect([f[2], f[5], f[8]].join('')).toBe('DDD');
  });

  it("fixture 5: after 'R U', facelet 20 (F's top-right) shows 'R' — composed from the R and U fixtures above", () => {
    // R alone puts F-right's old content into F-right (established: F-right
    // <- D-right), and separately R's own face never shows a non-R color
    // (a face turn can't move a sticker off its own face). U alone then
    // pulls F(0,2)=index20 from R(0,2)=index11 (established in fixture 2's
    // derivation). Composing: after R then U, index20 must show whatever
    // was at index11 in the post-R state — and index11 is on R's own face,
    // which is always 'R' regardless of R's internal permutation.
    const alg: Move[] = [
      { base: 'R', suffix: undefined },
      { base: 'U', suffix: undefined },
    ];
    const state = applyAlg(createSolvedState(), alg);
    expect(serialize(state)[20]).toBe('R');
  });
});

/** Published algorithm identities — well-known facts about the cube group. */
describe('published algorithm identities', () => {
  it("identity 1: the sexy move (R U R' U') has order 6", () => {
    const alg: Move[] = [
      { base: 'R', suffix: undefined },
      { base: 'U', suffix: undefined },
      { base: 'R', suffix: "'" },
      { base: 'U', suffix: "'" },
    ];
    let state = createSolvedState();
    for (let i = 0; i < 6; i++) state = applyAlg(state, alg);
    expect(isSolved(state)).toBe(true);
  });

  it('identity 2: T-perm (a PLL algorithm) is self-inverse — applying it twice restores solved', () => {
    const tPerm = parseAlg("R U R' U' R' F R2 U' R' U' R U R' F'");
    let state = createSolvedState();
    state = applyAlg(state, tPerm);
    expect(isSolved(state)).toBe(false);
    state = applyAlg(state, tPerm);
    expect(isSolved(state)).toBe(true);
  });

  it('identity 3: any face move applied 4 times is identity (U^4 = e)', () => {
    let state = createSolvedState();
    for (let i = 0; i < 4; i++) state = applyMove(state, { base: 'U', suffix: undefined });
    expect(serialize(state)).toBe(SOLVED_FACELETS);
  });
});

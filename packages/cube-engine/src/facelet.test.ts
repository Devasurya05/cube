import { describe, expect, it } from 'vitest';
import { InvalidStateError } from './errors.js';
import { deserialize, serialize } from './facelet.js';
import { applyAlg } from './moves.js';
import { createSolvedState } from './state.js';
import type { Move } from './types.js';

const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

const SCRAMBLE: Move[] = [
  { base: 'R', suffix: undefined },
  { base: 'U', suffix: undefined },
  { base: 'R', suffix: "'" },
  { base: 'F', suffix: '2' },
  { base: 'L', suffix: "'" },
  { base: 'D', suffix: '2' },
];

describe('deserialize', () => {
  it('round-trips the solved state', () => {
    expect(deserialize(SOLVED_FACELETS)).toEqual(createSolvedState());
  });

  it('round-trips a scrambled, reachable state', () => {
    const scrambled = applyAlg(createSolvedState(), SCRAMBLE);
    expect(deserialize(serialize(scrambled))).toEqual(scrambled);
  });

  it('rejects the wrong length', () => {
    expect(() => deserialize('UUU')).toThrow(InvalidStateError);
  });

  it('rejects invalid characters', () => {
    expect(() => deserialize(SOLVED_FACELETS.replace('U', 'X'))).toThrow(InvalidStateError);
  });

  it('rejects a face that does not appear exactly 9 times', () => {
    const broken = 'U'.repeat(10) + SOLVED_FACELETS.slice(10, 53) + 'R';
    expect(() => deserialize(broken)).toThrow(InvalidStateError);
  });

  it('rejects a corner shown with an impossible (non-corner) color combination', () => {
    // Swap facelet 9 (UFR's R-sticker) with facelet 45 (UBR's B-sticker).
    // Face counts stay balanced (still 9 of each letter), but UFR now
    // shows {U, F, B} — front and back on the same corner, impossible.
    const chars = SOLVED_FACELETS.split('');
    const tmp = chars[9]!;
    chars[9] = chars[45]!;
    chars[45] = tmp;
    expect(() => deserialize(chars.join(''))).toThrow(InvalidStateError);
  });

  it('rejects a corner twist-sum that is not divisible by 3 (single corner twisted alone)', () => {
    const scrambled = applyAlg(createSolvedState(), SCRAMBLE);
    const broken = { ...scrambled, co: [...scrambled.co] };
    broken.co[0] = ((broken.co[0]! + 1) % 3) as number;
    expect(() => deserialize(serialize(broken))).toThrow(InvalidStateError);
  });

  it('rejects an edge flip-sum that is not divisible by 2 (single edge flipped alone)', () => {
    const scrambled = applyAlg(createSolvedState(), SCRAMBLE);
    const broken = { ...scrambled, eo: [...scrambled.eo] };
    broken.eo[0] = ((broken.eo[0]! + 1) % 2) as number;
    expect(() => deserialize(serialize(broken))).toThrow(InvalidStateError);
  });

  it('rejects a corner/edge permutation parity mismatch (single corner pair swapped alone)', () => {
    const scrambled = applyAlg(createSolvedState(), SCRAMBLE);
    const cp = [...scrambled.cp];
    const tmp = cp[0]!;
    cp[0] = cp[1]!;
    cp[1] = tmp;
    const broken = { ...scrambled, cp };
    expect(() => deserialize(serialize(broken))).toThrow(InvalidStateError);
  });
});

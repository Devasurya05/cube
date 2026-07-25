import { describe, expect, it } from 'vitest';
import { InvalidAlgError } from './errors.js';
import { formatAlg, parseAlg } from './alg.js';

describe('parseAlg', () => {
  it('parses a mix of plain, prime, and half-turn moves', () => {
    expect(parseAlg("R U R' U' F2 x y z")).toEqual([
      { base: 'R', suffix: undefined },
      { base: 'U', suffix: undefined },
      { base: 'R', suffix: "'" },
      { base: 'U', suffix: "'" },
      { base: 'F', suffix: '2' },
      { base: 'x', suffix: undefined },
      { base: 'y', suffix: undefined },
      { base: 'z', suffix: undefined },
    ]);
  });

  it('parses slice moves M, E, S with all three suffix forms (docs/DECISIONS.md D-019)', () => {
    expect(parseAlg("M M' M2 E E' E2 S S' S2")).toEqual([
      { base: 'M', suffix: undefined },
      { base: 'M', suffix: "'" },
      { base: 'M', suffix: '2' },
      { base: 'E', suffix: undefined },
      { base: 'E', suffix: "'" },
      { base: 'E', suffix: '2' },
      { base: 'S', suffix: undefined },
      { base: 'S', suffix: "'" },
      { base: 'S', suffix: '2' },
    ]);
  });

  it('throws a typed, token-naming error on wide move Rw', () => {
    expect(() => parseAlg('Rw U')).toThrow(InvalidAlgError);
    expect(() => parseAlg('Rw U')).toThrow(/Rw/);
  });

  it('throws a typed, token-naming error on lowercase wide-style move u', () => {
    expect(() => parseAlg('u R')).toThrow(InvalidAlgError);
    expect(() => parseAlg('u R')).toThrow(/u/);
  });

  it('throws a typed error on an empty algorithm string', () => {
    expect(() => parseAlg('')).toThrow(InvalidAlgError);
    expect(() => parseAlg('   ')).toThrow(InvalidAlgError);
  });

  it('throws a typed, token-naming error on garbage tokens', () => {
    expect(() => parseAlg('R3')).toThrow(InvalidAlgError);
    expect(() => parseAlg('R3')).toThrow(/R3/);
    expect(() => parseAlg('@#$')).toThrow(InvalidAlgError);
  });
});

describe('formatAlg', () => {
  it('round-trips through parseAlg', () => {
    const alg = "R U R' U' F2 x y z";
    expect(formatAlg(parseAlg(alg))).toBe(alg);
  });
});

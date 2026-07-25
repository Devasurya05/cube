import { describe, expect, it } from 'vitest';
import { deserialize, serialize } from './facelet.js';
import { applyAlg, applyMove, invertMove } from './moves.js';
import { createRng } from './prng.js';
import { cloneState, createSolvedState } from './state.js';
import type { CubeState, Move, MoveBase } from './types.js';

const BASES: readonly MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z'];
const SUFFIXES: ReadonlyArray<Move['suffix']> = [undefined, "'", '2'];
const ITERATIONS = 10_000;

function randomMove(rng: ReturnType<typeof createRng>): Move {
  return {
    base: BASES[rng.nextInt(BASES.length)]!,
    suffix: SUFFIXES[rng.nextInt(SUFFIXES.length)],
  };
}

function randomState(rng: ReturnType<typeof createRng>): CubeState {
  const length = 5 + rng.nextInt(15);
  const moves: Move[] = [];
  for (let i = 0; i < length; i++) moves.push(randomMove(rng));
  return applyAlg(createSolvedState(), moves);
}

describe('engine properties — 10,000 seeded random iterations', () => {
  it('applyMove then invertMove(move) returns to the original state', () => {
    const rng = createRng(0xc0be_1);
    for (let i = 0; i < ITERATIONS; i++) {
      const state = randomState(rng);
      const move = randomMove(rng);
      const after = applyMove(applyMove(state, move), invertMove(move));
      expect(serialize(after)).toBe(serialize(state));
    }
  });

  it('deserialize(serialize(s)) equals s', () => {
    const rng = createRng(0xc0be_2);
    for (let i = 0; i < ITERATIONS; i++) {
      const state = randomState(rng);
      expect(deserialize(serialize(state))).toEqual(state);
    }
  });

  it('applyMove never mutates its input state', () => {
    const rng = createRng(0xc0be_3);
    for (let i = 0; i < ITERATIONS; i++) {
      const state = randomState(rng);
      const snapshot = cloneState(state);
      const move = randomMove(rng);
      applyMove(state, move);
      expect(state).toEqual(snapshot);
    }
  });

  it('applyAlg never mutates its input state', () => {
    const rng = createRng(0xc0be_4);
    for (let i = 0; i < ITERATIONS; i++) {
      const state = randomState(rng);
      const snapshot = cloneState(state);
      const moves = [randomMove(rng), randomMove(rng), randomMove(rng)];
      applyAlg(state, moves);
      expect(state).toEqual(snapshot);
    }
  });

  it('any move applied 4 times (2 for half-turns) from a random state is identity', () => {
    const rng = createRng(0xc0be_5);
    for (let i = 0; i < ITERATIONS; i++) {
      const state = randomState(rng);
      const base = BASES[rng.nextInt(BASES.length)]!;

      let plain = state;
      for (let n = 0; n < 4; n++) plain = applyMove(plain, { base, suffix: undefined });
      expect(serialize(plain)).toBe(serialize(state));

      let half = state;
      for (let n = 0; n < 2; n++) half = applyMove(half, { base, suffix: '2' });
      expect(serialize(half)).toBe(serialize(state));
    }
  });
});

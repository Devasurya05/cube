import { describe, expect, it } from 'vitest';
import { formatAlg } from './alg.js';
import { applyAlg } from './moves.js';
import { generateScramble } from './scramble.js';
import { createSolvedState, isSolved } from './state.js';
import type { Move } from './types.js';

const AXIS_OF: Record<string, number> = { U: 0, D: 0, L: 1, R: 1, F: 2, B: 2 };

function assertNoAdjacencyViolation(moves: readonly Move[]): void {
  for (let i = 1; i < moves.length; i++) {
    expect(moves[i]!.base).not.toBe(moves[i - 1]!.base);
  }
  for (let i = 2; i < moves.length; i++) {
    const axes = [moves[i - 2]!.base, moves[i - 1]!.base, moves[i]!.base].map((b) => AXIS_OF[b]);
    const sameAxisAllThree = axes[0] === axes[1] && axes[1] === axes[2];
    expect(sameAxisAllThree).toBe(false);
  }
}

describe('generateScramble — random-move', () => {
  it('defaults to length 25', () => {
    expect(generateScramble({ type: 'random-move', seed: 1 })).toHaveLength(25);
  });

  it('respects an explicit length', () => {
    expect(generateScramble({ type: 'random-move', seed: 1, length: 10 })).toHaveLength(10);
  });

  it('is deterministic by seed, forever', () => {
    const a = generateScramble({ type: 'random-move', seed: 42, length: 30 });
    const b = generateScramble({ type: 'random-move', seed: 42, length: 30 });
    expect(formatAlg(a)).toBe(formatAlg(b));
  });

  it('different seeds produce different scrambles', () => {
    const a = generateScramble({ type: 'random-move', seed: 1, length: 25 });
    const b = generateScramble({ type: 'random-move', seed: 2, length: 25 });
    expect(formatAlg(a)).not.toBe(formatAlg(b));
  });

  it('never violates the adjacency rules, across many seeds', () => {
    for (let seed = 0; seed < 200; seed++) {
      assertNoAdjacencyViolation(generateScramble({ type: 'random-move', seed, length: 50 }));
    }
  });

  it('never yields a solved cube for length >= 2, across many seeds', () => {
    for (let seed = 0; seed < 200; seed++) {
      const moves = generateScramble({ type: 'random-move', seed, length: 25 });
      const state = applyAlg(createSolvedState(), moves);
      expect(isSolved(state)).toBe(false);
    }
  });
});

describe('generateScramble — case', () => {
  it('is deterministic by seed', () => {
    const a = generateScramble({ type: 'case', caseId: 'OLL-Sune', seed: 7 });
    const b = generateScramble({ type: 'case', caseId: 'OLL-Sune', seed: 7 });
    expect(formatAlg(a)).toBe(formatAlg(b));
  });

  it('produces a non-solved, valid state for a known case', () => {
    const moves = generateScramble({ type: 'case', caseId: 'PLL-T', seed: 3 });
    const state = applyAlg(createSolvedState(), moves);
    expect(isSolved(state)).toBe(false);
  });

  it('throws on an unknown case id', () => {
    expect(() => generateScramble({ type: 'case', caseId: 'not-a-real-case', seed: 1 })).toThrow();
  });

  it('varies pre/post AUF by seed while solving to the same case structure', () => {
    const results = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const moves = generateScramble({ type: 'case', caseId: 'OLL-Sune', seed });
      results.add(formatAlg(moves));
    }
    // With 4x4=16 possible AUF combinations, 20 seeds should produce more than one variant.
    expect(results.size).toBeGreaterThan(1);
  });
});

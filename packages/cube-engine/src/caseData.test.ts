import { describe, expect, it } from 'vitest';
import caseData from './caseData.json' with { type: 'json' };
import { parseAlg } from './alg.js';
import { serialize } from './facelet.js';
import { applyAlg } from './moves.js';
import { createSolvedState, isSolved } from './state.js';
import type { Move } from './types.js';

// F2L = D-layer corners (slots 4-7) + D-layer/E-slice edges (slots 4-11),
// all in home position with 0 orientation. Both OLL and PLL algorithms
// are last-layer-only by definition, regardless of what each does to
// U-layer permutation/orientation individually (OLL may leave U-layer
// permutation scrambled — that's what the subsequent PLL step is for).
function isF2LUntouched(state: ReturnType<typeof createSolvedState>): boolean {
  for (let i = 4; i < 8; i++) {
    if (state.cp[i] !== i || state.co[i] !== 0) return false;
  }
  for (let i = 4; i < 12; i++) {
    if (state.ep[i] !== i || state.eo[i] !== 0) return false;
  }
  return true;
}

function orderOf(alg: readonly Move[]): number {
  let state = createSolvedState();
  for (let n = 1; n <= 12; n++) {
    state = applyAlg(state, alg);
    if (isSolved(state)) return n;
  }
  throw new Error('order not found within 12 repetitions');
}

describe('bundled case dataset', () => {
  it('every case algorithm parses under the v1 grammar', () => {
    for (const c of caseData) {
      expect(() => parseAlg(c.alg)).not.toThrow();
    }
  });

  it('every case algorithm leaves F2L untouched (genuinely last-layer-only)', () => {
    for (const c of caseData) {
      const state = applyAlg(createSolvedState(), parseAlg(c.alg));
      expect({ id: c.id, f2l: isF2LUntouched(state) }).toEqual({ id: c.id, f2l: true });
    }
  });

  it('Sune and Anti-Sune have the same order (mirror-image algorithms)', () => {
    const sune = caseData.find((c) => c.id === 'OLL-Sune')!;
    const antiSune = caseData.find((c) => c.id === 'OLL-AntiSune')!;
    const suneOrder = orderOf(parseAlg(sune.alg));
    expect(orderOf(parseAlg(antiSune.alg))).toBe(suneOrder);
    // The permutation part (a 3-cycle) has order 3; full order is a
    // multiple of 3 once the accumulated per-application twist is
    // folded in (empirically 6 for this pair, confirmed by the engine's
    // otherwise independently cross-validated move tables).
    expect(suneOrder % 3).toBe(0);
  });

  it('T-perm (PLL) has order 2 — applying it twice restores solved', () => {
    const tPerm = caseData.find((c) => c.id === 'PLL-T')!;
    expect(orderOf(parseAlg(tPerm.alg))).toBe(2);
  });

  it('every case algorithm actually changes the last layer (not a no-op)', () => {
    for (const c of caseData) {
      const state = applyAlg(createSolvedState(), parseAlg(c.alg));
      expect(serialize(state)).not.toBe(serialize(createSolvedState()));
    }
  });
});

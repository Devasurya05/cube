import { describe, expect, it } from 'vitest';
import { rotateAboutAxis, type Axis, type Vec3 } from './cubeGeometry';
import {
  angleAtPointOnAxis,
  clampLiveAngle,
  commitMove,
  decideDragCommit,
  normalizeAngleDelta,
  plainSignFor,
} from './dragTurn';

describe('angleAtPointOnAxis', () => {
  const AXES: readonly Axis[] = ['x', 'y', 'z'];
  const SAMPLE_POINTS: readonly Vec3[] = [
    { x: 1, y: 1, z: 1 },
    { x: 1, y: 1, z: -1 },
    { x: 1, y: -1, z: 0 },
    { x: 0.3, y: 1, z: 0.7 },
  ];
  const ANGLES = [0.1, 0.5, 1, -0.3, -1.2, Math.PI / 2, -Math.PI / 2];

  it('a positive-θ rotateAboutAxis rotation increases this angle by exactly θ, for every axis (cross-checked against rotateAboutAxis itself, not just the hand derivation)', () => {
    for (const axis of AXES) {
      for (const p of SAMPLE_POINTS) {
        for (const theta of ANGLES) {
          const before = angleAtPointOnAxis(axis, p);
          const after = angleAtPointOnAxis(axis, rotateAboutAxis(p, axis, theta));
          expect(normalizeAngleDelta(after - before)).toBeCloseTo(normalizeAngleDelta(theta), 10);
        }
      }
    }
  });
});

describe('normalizeAngleDelta', () => {
  it('leaves small deltas unchanged', () => {
    expect(normalizeAngleDelta(0.5)).toBeCloseTo(0.5);
    expect(normalizeAngleDelta(-0.5)).toBeCloseTo(-0.5);
  });

  it('wraps a near-2π delta to a small negative one', () => {
    expect(normalizeAngleDelta(2 * Math.PI - 0.1)).toBeCloseTo(-0.1);
  });

  it('wraps a near-negative-2π delta to a small positive one', () => {
    expect(normalizeAngleDelta(-(2 * Math.PI - 0.1))).toBeCloseTo(0.1);
  });

  it('keeps exactly π as π, not -π', () => {
    expect(normalizeAngleDelta(Math.PI)).toBeCloseTo(Math.PI);
  });
});

describe('clampLiveAngle', () => {
  it('passes through angles within a quarter turn', () => {
    expect(clampLiveAngle(0.5)).toBeCloseTo(0.5);
    expect(clampLiveAngle(-0.5)).toBeCloseTo(-0.5);
  });

  it('clamps to exactly ±π/2 beyond a quarter turn', () => {
    expect(clampLiveAngle(Math.PI)).toBeCloseTo(Math.PI / 2);
    expect(clampLiveAngle(-Math.PI)).toBeCloseTo(-Math.PI / 2);
  });
});

describe('plainSignFor', () => {
  it('matches the known signs of a representative sample of bases', () => {
    // R/U/F/S have generator sign -1; L/D/B/M/E have +1 (cubeGeometry.ts's
    // MOVE_GENERATORS) — spot-checked here as an independent sanity check.
    expect(plainSignFor('R')).toBe(-1);
    expect(plainSignFor('L')).toBe(1);
    expect(plainSignFor('U')).toBe(-1);
    expect(plainSignFor('D')).toBe(1);
    expect(plainSignFor('M')).toBe(1);
    expect(plainSignFor('S')).toBe(-1);
  });
});

describe('decideDragCommit', () => {
  it('springs back (no commit) for a small angle and slow velocity', () => {
    expect(decideDragCommit('R', { angle: 0.1, velocity: 0 })).toEqual({ commit: false });
  });

  it("commits once the angle passes the halfway threshold, direction from the angle sign matched against the base's plain sign", () => {
    // R's plainSign is -1, so a *positive* angle (opposite plainSign) is prime.
    const rPositive = decideDragCommit('R', { angle: Math.PI / 2, velocity: 0 });
    expect(rPositive).toEqual({ commit: true, suffix: "'" });
    const rNegative = decideDragCommit('R', { angle: -Math.PI / 2, velocity: 0 });
    expect(rNegative).toEqual({ commit: true, suffix: undefined });
    // L's plainSign is +1, so the mapping flips.
    const lPositive = decideDragCommit('L', { angle: Math.PI / 2, velocity: 0 });
    expect(lPositive).toEqual({ commit: true, suffix: undefined });
  });

  it('commits on a fast flick even with a negligible angle', () => {
    const fast = Math.PI / 2 / 100; // faster than the 150ms flick threshold
    expect(decideDragCommit('R', { angle: 0.01, velocity: fast })).toEqual({
      commit: true,
      suffix: "'",
    });
  });

  it('does not commit on a slow drag just below the angle threshold', () => {
    expect(decideDragCommit('R', { angle: Math.PI / 4 - 0.01, velocity: 0 })).toEqual({
      commit: false,
    });
  });

  it('a flick direction (velocity sign) decides suffix when the angle is negligible', () => {
    const fast = Math.PI / 2 / 100;
    const negative = decideDragCommit('R', { angle: 0, velocity: -fast });
    expect(negative).toEqual({ commit: true, suffix: undefined });
  });
});

describe('commitMove', () => {
  it('returns null for a non-commit decision', () => {
    expect(commitMove('R', { commit: false })).toBeNull();
  });

  it('returns the resolved Move for a commit decision', () => {
    expect(commitMove('R', { commit: true, suffix: "'" })).toEqual({ base: 'R', suffix: "'" });
  });
});

import { describe, expect, it } from 'vitest';
import { easeOutCubic, settleDurationMs, turnDurationMs } from './useTurnAnimation';

describe('easeOutCubic', () => {
  it('starts at 0 and ends at 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('is monotonically non-decreasing across the full range', () => {
    let prev = -Infinity;
    for (let t = 0; t <= 1; t += 0.05) {
      const value = easeOutCubic(t);
      expect(value).toBeGreaterThanOrEqual(prev);
      prev = value;
    }
  });

  it('front-loads progress relative to linear (fast start, decelerating finish)', () => {
    // The defining property of ease-*out*: at every interior point, eased
    // progress is ahead of where linear interpolation would be — the turn
    // covers more of its angle earlier, then settles into the finish.
    for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      expect(easeOutCubic(t)).toBeGreaterThan(t);
    }
  });

  it('clamps out-of-range input rather than extrapolating', () => {
    expect(easeOutCubic(-0.5)).toBe(0);
    expect(easeOutCubic(1.5)).toBe(1);
  });
});

describe('turnDurationMs', () => {
  it('is the full base duration for the first couple of queued turns', () => {
    expect(turnDurationMs(0)).toBe(90);
    expect(turnDurationMs(1)).toBe(90);
  });

  it('halves per turn queued beyond the first', () => {
    expect(turnDurationMs(2)).toBe(45);
  });

  it('never goes below the 30ms floor', () => {
    expect(turnDurationMs(3)).toBe(30);
    expect(turnDurationMs(10)).toBe(30);
    expect(turnDurationMs(1000)).toBe(30);
  });
});

describe('settleDurationMs', () => {
  it('returns the full queued duration when there is no start angle (the ordinary keyboard/gamepad case)', () => {
    expect(settleDurationMs(90, 0, Math.PI / 2)).toBe(90);
  });

  it('scales down proportionally to how much of the turn a live drag already covered', () => {
    // Already 50% of the way to the target (same sign) -> only 50% of the
    // normal settle time left (90 * 0.5 = 45ms, comfortably above the
    // 30ms floor so this isolates the scaling behavior from it).
    const totalAngle = Math.PI / 2;
    const startAngle = totalAngle * 0.5;
    expect(settleDurationMs(90, startAngle, totalAngle)).toBeCloseTo(45, 5);
  });

  it('floors at MIN_DURATION_MS rather than rounding a near-complete handoff down to an instant snap', () => {
    // 80% done -> 20% * 90ms = 18ms unfloored, below the 30ms floor.
    const totalAngle = Math.PI / 2;
    const startAngle = totalAngle * 0.8;
    expect(settleDurationMs(90, startAngle, totalAngle)).toBe(30);
  });

  it('falls back to the full duration for an opposite-sign start angle (never seen in practice, but not allowed to shrink the duration)', () => {
    const totalAngle = Math.PI / 2;
    expect(settleDurationMs(90, -totalAngle * 0.5, totalAngle)).toBe(90);
  });

  it('floors (does not go negative or elongate) for a start angle that overshoots the target', () => {
    // remainingFraction clamps to 0 ("nothing left to animate"), not >1 —
    // still floored at MIN_DURATION_MS rather than snapping instantly.
    const totalAngle = Math.PI / 2;
    expect(settleDurationMs(90, totalAngle * 2, totalAngle)).toBe(30);
  });

  it('falls back to the full duration rather than dividing by zero if totalAngle is ever 0 (defensive — no real move has a 0 turnAngle)', () => {
    expect(settleDurationMs(90, 0, 0)).toBe(90);
  });
});

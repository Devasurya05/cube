import { beforeEach, describe, expect, it } from 'vitest';
import {
  _resetTurnHandoffForTests,
  consumePendingTurnStartAngle,
  setPendingTurnStartAngle,
} from './turnHandoff';

beforeEach(() => {
  _resetTurnHandoffForTests();
});

describe('turnHandoff', () => {
  it('returns 0 when nothing is pending', () => {
    expect(consumePendingTurnStartAngle(1)).toBe(0);
  });

  it('returns the recorded angle for a matching seq, then clears it', () => {
    setPendingTurnStartAngle(5, 0.7);
    expect(consumePendingTurnStartAngle(5)).toBeCloseTo(0.7);
    expect(consumePendingTurnStartAngle(5)).toBe(0); // consumed, not reusable
  });

  it('returns 0 for a seq that does not match the pending one', () => {
    setPendingTurnStartAngle(5, 0.7);
    expect(consumePendingTurnStartAngle(6)).toBe(0);
    // The mismatched read must not have consumed it either.
    expect(consumePendingTurnStartAngle(5)).toBeCloseTo(0.7);
  });

  it('a later set replaces an earlier unconsumed one', () => {
    setPendingTurnStartAngle(5, 0.7);
    setPendingTurnStartAngle(6, -0.3);
    expect(consumePendingTurnStartAngle(5)).toBe(0); // overwritten, not stacked
    expect(consumePendingTurnStartAngle(6)).toBeCloseTo(-0.3);
  });
});

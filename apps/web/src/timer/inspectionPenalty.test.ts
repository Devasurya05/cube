import { describe, expect, it } from 'vitest';
import { computeInspectionPenalty } from './inspectionPenalty';

describe('computeInspectionPenalty', () => {
  it('applies no penalty well under 15s', () => {
    expect(computeInspectionPenalty(0)).toBeNull();
    expect(computeInspectionPenalty(10_000)).toBeNull();
  });

  it('applies no penalty at exactly 15s (the full inspection window, not an overrun)', () => {
    expect(computeInspectionPenalty(15_000)).toBeNull();
  });

  it('applies +2 just over 15s', () => {
    expect(computeInspectionPenalty(15_001)).toBe('+2');
  });

  it('applies +2 up to and including exactly 17s', () => {
    expect(computeInspectionPenalty(16_000)).toBe('+2');
    expect(computeInspectionPenalty(17_000)).toBe('+2');
  });

  it('applies DNF just over 17s', () => {
    expect(computeInspectionPenalty(17_001)).toBe('DNF');
  });

  it('applies DNF for any overrun well beyond 17s', () => {
    expect(computeInspectionPenalty(60_000)).toBe('DNF');
  });
});

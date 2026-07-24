import { describe, expect, it } from 'vitest';
import {
  computeAverage,
  computeMean,
  computePersonalBestAverage,
  computePersonalBestSingle,
  computeSingle,
  type SolveResult,
} from './stats';

function ok(id: string, timeMs: number): SolveResult {
  return { id, timeMs, penalty: 'OK' };
}
function plusTwo(id: string, timeMs: number): SolveResult {
  return { id, timeMs, penalty: '+2' };
}
function dnf(id: string, timeMs: number): SolveResult {
  return { id, timeMs, penalty: 'DNF' };
}

describe('computeSingle', () => {
  it('is null with no results', () => {
    expect(computeSingle([])).toBeNull();
  });

  it('is the most recent result, adjusted for a +2 penalty', () => {
    const results = [ok('a', 10_000), plusTwo('b', 9_000)];
    expect(computeSingle(results)).toBe(11_000);
  });

  it('is DNF when the most recent result is DNF, regardless of earlier results', () => {
    const results = [ok('a', 8_000), dnf('b', 9_000)];
    expect(computeSingle(results)).toBe('DNF');
  });
});

describe('computeMean', () => {
  it('is null with no results', () => {
    expect(computeMean([])).toBeNull();
  });

  it('averages every given result with no drops', () => {
    const results = [ok('a', 10_000), ok('b', 12_000), ok('c', 14_000)];
    expect(computeMean(results)).toBe(12_000);
  });

  it('applies +2 before averaging', () => {
    const results = [ok('a', 10_000), plusTwo('b', 10_000)];
    expect(computeMean(results)).toBe(11_000);
  });

  it('is DNF if any result in the set is DNF (nothing gets dropped to absorb it)', () => {
    const results = [ok('a', 10_000), ok('b', 11_000), dnf('c', 12_000)];
    expect(computeMean(results)).toBe('DNF');
  });
});

describe('computeAverage (Ao5/Ao12)', () => {
  it('is null below the window size — boundary at 4 vs 5', () => {
    const four = [ok('a', 1), ok('b', 2), ok('c', 3), ok('d', 4)];
    expect(computeAverage(four, 5)).toBeNull();
    const five = [...four, ok('e', 5)];
    expect(computeAverage(five, 5)).not.toBeNull();
  });

  it('is null below the window size — boundary at 11 vs 12', () => {
    const eleven = Array.from({ length: 11 }, (_, i) => ok(`s${i}`, (i + 1) * 1_000));
    expect(computeAverage(eleven, 12)).toBeNull();
    const twelve = [...eleven, ok('s11', 12_000)];
    expect(computeAverage(twelve, 12)).not.toBeNull();
  });

  it('drops the single best and single worst of an all-clean Ao5', () => {
    const results = [
      ok('a', 10_000),
      ok('b', 11_000),
      ok('c', 12_000),
      ok('d', 13_000),
      ok('e', 14_000),
    ];
    // drop 10_000 (best) and 14_000 (worst); mean of 11/12/13k = 12_000
    expect(computeAverage(results, 5)).toBe(12_000);
  });

  it('only considers the most recent windowSize results', () => {
    const stale = [ok('x', 999_000), ok('y', 999_000)]; // would blow up the average if included
    const recent = [
      ok('a', 10_000),
      ok('b', 11_000),
      ok('c', 12_000),
      ok('d', 13_000),
      ok('e', 14_000),
    ];
    expect(computeAverage([...stale, ...recent], 5)).toBe(12_000);
  });

  it('a single DNF in the window counts as the dropped worst, leaving a real numeric average', () => {
    const results = [
      ok('a', 10_000),
      ok('b', 11_000),
      dnf('c', 999),
      ok('d', 13_000),
      ok('e', 14_000),
    ];
    // sorted-by-time-with-DNF-worst: 10k, 11k, 13k, 14k, DNF -> drop 10k and DNF -> mean(11k,13k,14k)=12_666.67 -> rounds to 12_667
    expect(computeAverage(results, 5)).toBe(12_667);
  });

  it('two or more DNFs in the window make the whole average DNF', () => {
    const results = [ok('a', 10_000), dnf('b', 1), dnf('c', 2), ok('d', 13_000), ok('e', 14_000)];
    expect(computeAverage(results, 5)).toBe('DNF');
  });

  it('applies +2 penalties before sorting/dropping', () => {
    const results = [
      ok('a', 10_000),
      ok('b', 11_000),
      plusTwo('c', 10_500), // adjusted to 12_500
      ok('d', 13_000),
      ok('e', 14_000),
    ];
    // adjusted values: 10k,11k,12.5k,13k,14k -> drop 10k and 14k -> mean(11k,12.5k,13k)=12_166.67 -> 12_167
    expect(computeAverage(results, 5)).toBe(12_167);
  });

  it('Ao12 drops one best and one worst out of 12', () => {
    const results = Array.from({ length: 12 }, (_, i) => ok(`s${i}`, (i + 1) * 1_000));
    // times 1000..12000; drop 1000 (best) and 12000 (worst); mean of 2000..11000 = 6500
    expect(computeAverage(results, 12)).toBe(6_500);
  });

  it('Ao12 with exactly two DNFs is DNF', () => {
    const results = [
      ...Array.from({ length: 10 }, (_, i) => ok(`s${i}`, (i + 1) * 1_000)),
      dnf('d1', 1),
      dnf('d2', 2),
    ];
    expect(computeAverage(results, 12)).toBe('DNF');
  });
});

describe('computePersonalBestSingle', () => {
  it('is null with no non-DNF results', () => {
    expect(computePersonalBestSingle([])).toBeNull();
    expect(computePersonalBestSingle([dnf('a', 1), dnf('b', 2)])).toBeNull();
  });

  it('is the fastest adjusted time across all history, ignoring DNFs', () => {
    const results = [ok('a', 15_000), plusTwo('b', 8_000), ok('c', 9_500), dnf('d', 1)];
    // adjusted: 15_000, 10_000, 9_500, DNF -> best is 9_500
    expect(computePersonalBestSingle(results)).toBe(9_500);
  });
});

describe('computePersonalBestAverage', () => {
  it('is null below the window size', () => {
    const four = [ok('a', 1), ok('b', 2), ok('c', 3), ok('d', 4)];
    expect(computePersonalBestAverage(four, 5)).toBeNull();
  });

  it('finds the best rolling Ao5 across all of history, not just the most recent window', () => {
    // First 5: 10k,11k,12k,13k,14k -> avg 12_000 (drop 10k/14k, mean 11/12/13k)
    // Sliding by one drops the 10k and adds a slow 20k: 11k,12k,13k,14k,20k -> drop 11k/20k, mean 12/13/14k = 13_000 (worse)
    const results = [
      ok('a', 10_000),
      ok('b', 11_000),
      ok('c', 12_000),
      ok('d', 13_000),
      ok('e', 14_000),
      ok('f', 20_000),
    ];
    expect(computePersonalBestAverage(results, 5)).toBe(12_000);
  });
});

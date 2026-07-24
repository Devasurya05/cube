export type Penalty = 'OK' | '+2' | 'DNF';

/** One completed, stats-eligible solve. `timeMs` is the raw (pre-penalty) time; aborted attempts are never turned into a SolveResult (ARCHITECTURE.md §4.1/§8: DNF is a penalty on a real recorded time, not an aborted attempt). */
export interface SolveResult {
  readonly id: string;
  readonly timeMs: number;
  readonly penalty: Penalty;
}

/** A stat is a millisecond number, the string 'DNF', or null when there isn't enough data yet (e.g. Ao5 with fewer than 5 solves). */
export type StatValue = number | 'DNF' | null;

const PLUS_TWO_MS = 2_000;

/** The time a result actually counts as, per WCA penalty rules: DNF has no numeric time; +2 adds two seconds. */
function adjustedMs(result: SolveResult): number | 'DNF' {
  if (result.penalty === 'DNF') return 'DNF';
  if (result.penalty === '+2') return result.timeMs + PLUS_TWO_MS;
  return result.timeMs;
}

/** Most recent solve's result. `results` is assumed chronological (oldest first). */
export function computeSingle(results: readonly SolveResult[]): StatValue {
  if (results.length === 0) return null;
  return adjustedMs(results[results.length - 1]!);
}

/** Plain arithmetic mean of every given result, no drops — used both for a rolling "mean of N" and, called with the full session, "session mean". Any DNF among them makes the whole mean DNF (nothing is dropped to absorb it). */
export function computeMean(results: readonly SolveResult[]): StatValue {
  if (results.length === 0) return null;
  const values = results.map(adjustedMs);
  if (values.includes('DNF')) return 'DNF';
  const numeric = values as number[];
  return Math.round(numeric.reduce((sum, v) => sum + v, 0) / numeric.length);
}

/** WCA-style Ao5/Ao12: the most recent `windowSize` results, dropping the single best and single worst (DNF always sorts as worst), averaging what remains. Two or more DNFs in the window can't both be the one dropped "worst", so the average itself is DNF. Null if fewer than `windowSize` results exist yet. */
export function computeAverage(results: readonly SolveResult[], windowSize: 5 | 12): StatValue {
  if (results.length < windowSize) return null;
  const window = results.slice(results.length - windowSize);
  const values = window.map(adjustedMs);
  const dnfCount = values.filter((v) => v === 'DNF').length;
  if (dnfCount >= 2) return 'DNF';

  const sorted = [...values].sort((a, b) => {
    const an = a === 'DNF' ? Infinity : a;
    const bn = b === 'DNF' ? Infinity : b;
    return an - bn;
  });
  const trimmed = sorted.slice(1, sorted.length - 1);
  const numeric = trimmed as number[]; // dnfCount < 2 guarantees a lone DNF sorted last and was trimmed away
  return Math.round(numeric.reduce((sum, v) => sum + v, 0) / numeric.length);
}

/** Best (lowest) single across all results, ignoring DNFs. Null if there are no non-DNF results. */
export function computePersonalBestSingle(results: readonly SolveResult[]): StatValue {
  const numeric = results.map(adjustedMs).filter((v): v is number => v !== 'DNF');
  if (numeric.length === 0) return null;
  return Math.min(...numeric);
}

/** Best (lowest) Ao5/Ao12 across every rolling window in history, not just the most recent one. Null if history is shorter than `windowSize`. */
export function computePersonalBestAverage(
  results: readonly SolveResult[],
  windowSize: 5 | 12,
): StatValue {
  let best: number | null = null;
  for (let end = windowSize; end <= results.length; end++) {
    const windowAverage = computeAverage(results.slice(end - windowSize, end), windowSize);
    if (typeof windowAverage === 'number' && (best === null || windowAverage < best)) {
      best = windowAverage;
    }
  }
  return best;
}

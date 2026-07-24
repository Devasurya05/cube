export type InspectionPenalty = '+2' | 'DNF' | null;

const PLUS_TWO_THRESHOLD_MS = 15_000;
const DNF_THRESHOLD_MS = 17_000;

/**
 * ARCHITECTURE.md §8 / WCA regulation 4b: no penalty at or under 15s;
 * exceeding 15s (i.e. > 15s, up to and including 17s) is +2; exceeding 17s
 * is DNF. `inspectionDurationMs` is the elapsed time from INSPECTION_STARTED
 * to TIMER_STARTED (i.e. how long the countdown ran before the solve began).
 */
export function computeInspectionPenalty(inspectionDurationMs: number): InspectionPenalty {
  if (inspectionDurationMs > DNF_THRESHOLD_MS) return 'DNF';
  if (inspectionDurationMs > PLUS_TWO_THRESHOLD_MS) return '+2';
  return null;
}

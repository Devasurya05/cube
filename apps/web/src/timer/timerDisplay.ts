import type { AnyAttemptEvent } from 'cube-engine';
import type { TimerPhase } from './timerPhase';
import type { TimerResult } from './timerStore';

const INSPECTION_MS = 15_000;

export interface TimerDisplay {
  readonly phase: TimerPhase;
  /** ms since the phase-relevant reference point (inspection start while inspecting/armed, TIMER_STARTED while running); 0 otherwise. */
  readonly elapsedMs: number;
  /** ms left of the 15s inspection window; negative once overrun. Null outside inspecting/armed. */
  readonly inspectionRemainingMs: number | null;
}

function findT(events: readonly AnyAttemptEvent[], type: AnyAttemptEvent['type']): number | null {
  const event = events.find((e) => e.type === type);
  return event ? event.t : null;
}

/** Pure derivation of what the Timer UI should show right now, given the current phase, the attempt's event log so far, and a live "now" (timer/timerStore.ts's getElapsedT()). Kept separate from Timer.tsx so the display math is unit-testable without mounting React/R3F. */
export function computeTimerDisplay(
  phase: TimerPhase,
  events: readonly AnyAttemptEvent[],
  nowT: number,
): TimerDisplay {
  if (phase === 'inspecting' || phase === 'armed') {
    const inspectionStart = findT(events, 'INSPECTION_STARTED');
    if (inspectionStart === null) {
      // Inspection is off — still armable, just nothing to count down.
      return { phase, elapsedMs: 0, inspectionRemainingMs: null };
    }
    const elapsed = nowT - inspectionStart;
    return { phase, elapsedMs: elapsed, inspectionRemainingMs: INSPECTION_MS - elapsed };
  }
  if (phase === 'running') {
    const started = findT(events, 'TIMER_STARTED');
    return { phase, elapsedMs: started === null ? 0 : nowT - started, inspectionRemainingMs: null };
  }
  return { phase, elapsedMs: 0, inspectionRemainingMs: null };
}

/** "0.00" / "12.34" / "1:05.43" — centisecond precision (2 decimal places) is the conventional cubing-timer display; the underlying record stays millisecond-precise (ARCHITECTURE.md §8). */
export function formatElapsedMs(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalCentiseconds = Math.floor(clamped / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const cs = String(centiseconds).padStart(2, '0');
  if (minutes > 0) {
    return `${minutes}:${String(seconds).padStart(2, '0')}.${cs}`;
  }
  return `${seconds}.${cs}`;
}

/** Whole seconds remaining, floor-rounded, for the inspection countdown display ("15", "14", ... "0"). Negative once overrun. `|| 0` normalizes -0 (e.g. -500ms) to a plain 0 so the UI never displays "-0". */
export function formatInspectionSeconds(remainingMs: number): number {
  return Math.ceil(remainingMs / 1000) || 0;
}

/** The big central number/word Timer.tsx renders for the given phase — pulled out as pure, tested logic so the component itself stays a thin render. */
export function formatMainDisplay(
  phase: TimerPhase,
  display: TimerDisplay,
  lastResult: TimerResult | null,
): string {
  switch (phase) {
    case 'inspecting':
    case 'armed':
      if (display.inspectionRemainingMs === null) return 'Ready';
      return String(Math.max(0, formatInspectionSeconds(display.inspectionRemainingMs)));
    case 'running':
      return formatElapsedMs(display.elapsedMs);
    case 'stopped':
      if (!lastResult) return '0.00';
      return lastResult.penalty === 'DNF' ? 'DNF' : formatElapsedMs(lastResult.resultMs!);
    case 'idle':
    default:
      return '0.00';
  }
}

/** Screen-reader announcement text for a just-finished solve (Timer.tsx's aria-live region) — the raw ticking display is aria-hidden (announcing it every frame would be unusable), so this is the one meaningful thing assistive tech hears per attempt, mirroring status/SolvedAnnouncer.tsx's pattern. */
export function formatResultAnnouncement(result: TimerResult | null): string {
  if (!result) return '';
  if (result.penalty === 'DNF') return 'Solve complete: DNF.';
  if (result.penalty === '+2') {
    return `Solve complete: ${formatElapsedMs(result.timeMs)} seconds, plus two penalty. Result: ${formatElapsedMs(result.resultMs!)} seconds.`;
  }
  return `Solve complete: ${formatElapsedMs(result.resultMs!)} seconds.`;
}

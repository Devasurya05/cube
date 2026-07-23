/** Event schema per ARCHITECTURE.md §4.1 — owned by cube-engine, shared with the server. */

export interface ScrambleInfo {
  readonly alg: string;
  readonly seed: number;
  readonly source: 'client' | 'server';
}

export interface AttemptEvent<T extends string = string, P = unknown> {
  readonly id: string; // UUID v4, client-generated
  readonly type: T;
  readonly t: number; // integer ms since ATTEMPT_CREATED, monotonic clock
  readonly payload: P;
}

export type AttemptCreatedEvent = AttemptEvent<
  'ATTEMPT_CREATED',
  { scramble: ScrambleInfo; engineVersion: string }
>;
export type InspectionStartedEvent = AttemptEvent<'INSPECTION_STARTED', Record<string, never>>;
export type TimerStartedEvent = AttemptEvent<'TIMER_STARTED', Record<string, never>>;
export type MoveEvent = AttemptEvent<'MOVE', { move: string }>;
export type TimerStoppedEvent = AttemptEvent<'TIMER_STOPPED', Record<string, never>>;
export type PenaltyAppliedEvent = AttemptEvent<
  'PENALTY_APPLIED',
  { kind: '+2' | 'DNF'; reason: 'inspection-overrun' | 'manual' }
>;
export type AttemptAbortedEvent = AttemptEvent<'ATTEMPT_ABORTED', Record<string, never>>;

export type AnyAttemptEvent =
  | AttemptCreatedEvent
  | InspectionStartedEvent
  | TimerStartedEvent
  | MoveEvent
  | TimerStoppedEvent
  | PenaltyAppliedEvent
  | AttemptAbortedEvent;

/** One attempt = one append-only, immutable event log (ARCHITECTURE.md §4). */
export interface SolveAttempt {
  readonly events: readonly AnyAttemptEvent[];
}

export type ValidationResult =
  | { readonly valid: true; readonly elapsedMs: number }
  | { readonly valid: false; readonly reason: string };

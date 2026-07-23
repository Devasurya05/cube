// Public API — exact surface per ARCHITECTURE.md §3.4. Do not add exports
// without a docs/DECISIONS.md entry.

// state
export { createSolvedState, isSolved, cloneState } from './state.js';
export { serialize, deserialize } from './facelet.js';

// moves
export { parseAlg, formatAlg } from './alg.js';
export { applyMove, applyAlg, invertMove, invertAlg } from './moves.js';

// scrambling (deterministic by seed)
export { generateScramble } from './scramble.js';

// solve validation (used identically by client UI and Edge Functions)
export { validateAttempt } from './validateAttempt.js';

// types
export type { CubeState, Move, MoveBase, MoveSuffix, ScrambleOptions } from './types.js';
export { GRAMMAR_VERSION } from './types.js';
export type {
  AttemptEvent,
  AnyAttemptEvent,
  AttemptCreatedEvent,
  InspectionStartedEvent,
  TimerStartedEvent,
  MoveEvent,
  TimerStoppedEvent,
  PenaltyAppliedEvent,
  AttemptAbortedEvent,
  ScrambleInfo,
  SolveAttempt,
  ValidationResult,
} from './events.js';

// errors
export { InvalidAlgError, InvalidStateError } from './errors.js';

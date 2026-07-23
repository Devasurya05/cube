import { formatAlg, parseAlg } from './alg.js';
import type { AnyAttemptEvent, SolveAttempt, ValidationResult } from './events.js';
import { applyAlg, applyMove } from './moves.js';
import { generateScramble } from './scramble.js';
import { createSolvedState, isSolved } from './state.js';

const MIN_SOLVE_MS = 500;

function invalid(reason: string): ValidationResult {
  return { valid: false, reason };
}

/**
 * Replays a `SolveAttempt` event log and checks: the scramble parses and
 * matches its seed, every move is grammatical, `t` values are monotonic,
 * timer events are well-ordered, the replayed final state is solved, and
 * elapsed time is at least 500 ms (ARCHITECTURE.md §4.1). Used identically
 * by the client and by server-side Edge Functions.
 */
export function validateAttempt(attempt: SolveAttempt): ValidationResult {
  const events = attempt.events;
  if (events.length === 0) {
    return invalid('empty event log');
  }

  const first = events[0]!;
  if (first.type !== 'ATTEMPT_CREATED') {
    return invalid('first event must be ATTEMPT_CREATED');
  }

  for (let i = 1; i < events.length; i++) {
    if (events[i]!.t < events[i - 1]!.t) {
      return invalid(`event t values are not monotonic at index ${i}`);
    }
  }

  const created = first as Extract<AnyAttemptEvent, { type: 'ATTEMPT_CREATED' }>;
  const { scramble } = created.payload;

  let scrambleMoves;
  try {
    scrambleMoves = parseAlg(scramble.alg);
  } catch {
    return invalid('scramble algorithm does not parse');
  }

  const regenerated = generateScramble({
    type: 'random-move',
    seed: scramble.seed,
    length: scrambleMoves.length,
  });
  if (formatAlg(regenerated) !== formatAlg(scrambleMoves)) {
    return invalid('scramble does not match its seed');
  }

  if (events.some((e) => e.type === 'ATTEMPT_ABORTED')) {
    return invalid('attempt was aborted');
  }

  const timerStartedIndex = events.findIndex((e) => e.type === 'TIMER_STARTED');
  const timerStoppedIndex = events.findIndex((e) => e.type === 'TIMER_STOPPED');
  if (timerStartedIndex === -1 || timerStoppedIndex === -1) {
    return invalid('missing TIMER_STARTED or TIMER_STOPPED');
  }
  if (timerStoppedIndex < timerStartedIndex) {
    return invalid('TIMER_STOPPED occurs before TIMER_STARTED');
  }
  const firstMoveIndex = events.findIndex((e) => e.type === 'MOVE');
  if (firstMoveIndex !== -1 && firstMoveIndex < timerStartedIndex) {
    return invalid('a MOVE event occurs before TIMER_STARTED');
  }

  let state = applyAlg(createSolvedState(), scrambleMoves);
  for (const event of events) {
    if (event.type !== 'MOVE') continue;
    const moveEvent = event as Extract<AnyAttemptEvent, { type: 'MOVE' }>;
    let moves;
    try {
      moves = parseAlg(moveEvent.payload.move);
    } catch {
      return invalid(`malformed move "${moveEvent.payload.move}"`);
    }
    if (moves.length !== 1) {
      return invalid(`MOVE event must contain exactly one move, got "${moveEvent.payload.move}"`);
    }
    state = applyMove(state, moves[0]!);
  }

  if (!isSolved(state)) {
    return invalid('final state is not solved');
  }

  const elapsedMs = events[timerStoppedIndex]!.t - events[timerStartedIndex]!.t;
  if (elapsedMs < MIN_SOLVE_MS) {
    return invalid(`elapsed time ${elapsedMs}ms is below the ${MIN_SOLVE_MS}ms plausibility floor`);
  }

  return { valid: true, elapsedMs };
}

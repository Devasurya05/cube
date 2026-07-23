import { applyQuarterTurn } from './moveTables.js';
import type { CubeState, Move, MoveSuffix } from './types.js';

function quarterTurnCount(suffix: MoveSuffix): number {
  if (suffix === undefined) return 1;
  if (suffix === '2') return 2;
  return 3; // "'"
}

export function applyMove(state: CubeState, move: Move): CubeState {
  let result = state;
  const count = quarterTurnCount(move.suffix);
  for (let i = 0; i < count; i++) {
    result = applyQuarterTurn(result, move.base);
  }
  return result;
}

export function applyAlg(state: CubeState, moves: readonly Move[]): CubeState {
  return moves.reduce((acc, move) => applyMove(acc, move), state);
}

export function invertMove(move: Move): Move {
  if (move.suffix === '2') return move; // half-turns are self-inverse
  return { base: move.base, suffix: move.suffix === "'" ? undefined : "'" };
}

export function invertAlg(moves: readonly Move[]): Move[] {
  return moves
    .slice()
    .reverse()
    .map((m) => invertMove(m));
}

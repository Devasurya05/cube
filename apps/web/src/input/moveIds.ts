import { formatAlg, type Move, type MoveBase, type MoveSuffix } from 'cube-engine';

/** A move rendered as its §3.3 notation string, e.g. "U", "U'", "U2" — used as a map key everywhere in the input system. */
export type MoveId = string;

const MOVE_BASES: readonly MoveBase[] = [
  'U',
  'D',
  'L',
  'R',
  'F',
  'B',
  'M',
  'E',
  'S',
  'x',
  'y',
  'z',
];
const SUFFIXES: readonly MoveSuffix[] = [undefined, "'", '2'];

/** All 36 moves in the grammar (18 face turns + 9 slice moves + 9 whole-cube rotations — docs/DECISIONS.md D-019). */
export const ALL_MOVES: readonly Move[] = MOVE_BASES.flatMap((base) =>
  SUFFIXES.map((suffix) => ({ base, suffix })),
);

export function moveId(move: Move): MoveId {
  return formatAlg([move]);
}

export const ALL_MOVE_IDS: readonly MoveId[] = ALL_MOVES.map(moveId);

const MOVE_BY_ID = new Map<MoveId, Move>(ALL_MOVES.map((m) => [moveId(m), m]));

export function moveFromId(id: MoveId): Move | undefined {
  return MOVE_BY_ID.get(id);
}

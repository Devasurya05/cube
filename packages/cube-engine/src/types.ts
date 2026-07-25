/** Grammar version for `parseAlg`/`formatAlg` — see ARCHITECTURE.md §3.3.
 * v2 (docs/DECISIONS.md D-019) added slice moves (M E S) to v1's face
 * turns + whole-cube rotations. Wide moves, multi-layer notation, and
 * anything specific to cubes larger than 3x3 remain out of scope. */
export const GRAMMAR_VERSION = 2;

export interface CubeState {
  readonly cp: ReadonlyArray<number>; // corner permutation, length 8
  readonly co: ReadonlyArray<number>; // corner orientation, length 8, values 0-2
  readonly ep: ReadonlyArray<number>; // edge permutation, length 12
  readonly eo: ReadonlyArray<number>; // edge orientation, length 12, values 0-1
  readonly cc: ReadonlyArray<number>; // center permutation, length 6
}

export type MoveBase = 'U' | 'D' | 'L' | 'R' | 'F' | 'B' | 'M' | 'E' | 'S' | 'x' | 'y' | 'z';
export type MoveSuffix = "'" | '2' | undefined;

export interface Move {
  readonly base: MoveBase;
  readonly suffix: MoveSuffix;
}

export type ScrambleOptions =
  | { readonly type: 'random-move'; readonly length?: number; readonly seed: number }
  | { readonly type: 'case'; readonly caseId: string; readonly seed: number };

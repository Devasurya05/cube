import { decodeFacelets, serialize } from './facelet.js';
import {
  faceForNormal,
  faceletIndex,
  faceletPosition,
  faceNormal,
  faceOf,
  colOf,
  rowOf,
} from './faceGrid.js';
import { rotateQuarter, type Axis, type Vec3 } from './geometry.js';
import type { CubeState, MoveBase } from './types.js';

/**
 * Each base move is a quarter turn about one axis, affecting only the
 * facelets whose position matches `affects`. Face turns affect one layer;
 * whole-cube rotations (x/y/z) affect everything. Sign/axis per face and
 * the x/y/z-matches-R/U/F convention are derived and cross-checked in
 * README.md.
 */
interface GeneratorSpec {
  readonly axis: Axis;
  readonly sign: 1 | -1;
  readonly affects: (pos: Vec3) => boolean;
}

const GENERATORS: Record<MoveBase, GeneratorSpec> = {
  U: { axis: 'y', sign: -1, affects: (p) => p.y === 1 },
  D: { axis: 'y', sign: 1, affects: (p) => p.y === -1 },
  L: { axis: 'x', sign: 1, affects: (p) => p.x === -1 },
  R: { axis: 'x', sign: -1, affects: (p) => p.x === 1 },
  F: { axis: 'z', sign: -1, affects: (p) => p.z === 1 },
  B: { axis: 'z', sign: 1, affects: (p) => p.z === -1 },
  // Slice moves (docs/DECISIONS.md D-019): the layer between a face pair,
  // by WCA convention rotating the same direction as the named face it
  // "follows" — M follows L, E follows D, S follows F. Each `affects`
  // predicate is the zero-coordinate plane on that axis; corners never
  // have a zero coordinate on any axis, so they're automatically and
  // correctly excluded with no special-casing (see README.md §6).
  M: { axis: 'x', sign: 1, affects: (p) => p.x === 0 },
  E: { axis: 'y', sign: 1, affects: (p) => p.y === 0 },
  S: { axis: 'z', sign: -1, affects: (p) => p.z === 0 },
  x: { axis: 'x', sign: -1, affects: () => true },
  y: { axis: 'y', sign: -1, affects: () => true },
  z: { axis: 'z', sign: -1, affects: () => true },
};

/** perm[target] = source: the new facelet at `target` takes the color the old facelet at `source` had. */
function buildPermutation(spec: GeneratorSpec): number[] {
  const perm = Array.from({ length: 54 }, (_, i) => i);

  for (let source = 0; source < 54; source++) {
    const face = faceOf(source);
    const row = rowOf(source);
    const col = colOf(source);
    const position = faceletPosition(face, row, col);
    if (!spec.affects(position)) continue;

    const newPosition = rotateQuarter(position, spec.axis, spec.sign);
    const newNormal = rotateQuarter(faceNormal(face), spec.axis, spec.sign);
    const targetFace = faceForNormal(newNormal);

    let targetIndex = -1;
    outer: for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const p = faceletPosition(targetFace, r, c);
        if (p.x === newPosition.x && p.y === newPosition.y && p.z === newPosition.z) {
          targetIndex = faceletIndex(targetFace, r, c);
          break outer;
        }
      }
    }
    if (targetIndex === -1) {
      throw new Error('internal error: no matching target facelet for move table construction');
    }
    perm[targetIndex] = source;
  }

  return perm;
}

const BASES: readonly MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z'];

function buildAllPermutations(): Record<MoveBase, readonly number[]> {
  const table = {} as Record<MoveBase, readonly number[]>;
  for (const base of BASES) {
    table[base] = buildPermutation(GENERATORS[base]);
  }
  return table;
}

const PERMUTATIONS: Record<MoveBase, readonly number[]> = buildAllPermutations();

/** Apply a single quarter turn of `base` (suffix handling lives in moves.ts). */
export function applyQuarterTurn(state: CubeState, base: MoveBase): CubeState {
  const facelets = serialize(state);
  const perm = PERMUTATIONS[base];
  const chars = new Array<string>(54);
  for (let t = 0; t < 54; t++) {
    chars[t] = facelets[perm[t]!]!;
  }
  return decodeFacelets(chars.join(''));
}

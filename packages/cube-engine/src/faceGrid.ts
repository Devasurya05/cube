import type { Vec3 } from './geometry.js';

/**
 * Facelet layout for each face, derived (not guessed) from a fixed viewing
 * convention per face: looking at the face from outside, `rowDir` is the
 * world direction of the top row (row 0), `colDir` is the world direction
 * of the left column (col 0). Row/col 1 is the center line/row (zero along
 * that axis); row/col 2 is the opposite of row/col 0. This one definition
 * drives both facelet serialization and move-table construction, so there
 * is a single source of truth for cube geometry. Full derivation and
 * cross-checks are recorded in README.md.
 */
export const FACE_ORDER = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = (typeof FACE_ORDER)[number];

interface FaceGrid {
  readonly normal: Vec3;
  readonly rowDir: Vec3;
  readonly colDir: Vec3;
}

const FACE_GRIDS: Record<Face, FaceGrid> = {
  U: { normal: { x: 0, y: 1, z: 0 }, rowDir: { x: 0, y: 0, z: -1 }, colDir: { x: -1, y: 0, z: 0 } },
  D: { normal: { x: 0, y: -1, z: 0 }, rowDir: { x: 0, y: 0, z: 1 }, colDir: { x: -1, y: 0, z: 0 } },
  F: { normal: { x: 0, y: 0, z: 1 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: -1, y: 0, z: 0 } },
  B: { normal: { x: 0, y: 0, z: -1 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: 1, y: 0, z: 0 } },
  R: { normal: { x: 1, y: 0, z: 0 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: 0, y: 0, z: 1 } },
  L: { normal: { x: -1, y: 0, z: 0 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: 0, y: 0, z: -1 } },
};

function axisFactor(index: number): number {
  // row/col 0 -> +1, 1 -> 0, 2 -> -1
  return 1 - index;
}

function addScaled(a: Vec3, s: number, b: Vec3): Vec3 {
  return { x: a.x + s * b.x, y: a.y + s * b.y, z: a.z + s * b.z };
}

/** World-space position of the sticker at (face, row, col), row/col in 0..2. */
export function faceletPosition(face: Face, row: number, col: number): Vec3 {
  const grid = FACE_GRIDS[face];
  let pos = grid.normal;
  pos = addScaled(pos, axisFactor(row), grid.rowDir);
  pos = addScaled(pos, axisFactor(col), grid.colDir);
  return pos;
}

/** Facelet string index (0-53) for (face, row, col). */
export function faceletIndex(face: Face, row: number, col: number): number {
  return FACE_ORDER.indexOf(face) * 9 + row * 3 + col;
}

export function faceOf(index: number): Face {
  return FACE_ORDER[Math.floor(index / 9)]!;
}

export function rowOf(index: number): number {
  return Math.floor((index % 9) / 3);
}

export function colOf(index: number): number {
  return index % 3;
}

export function faceNormal(face: Face): Vec3 {
  return FACE_GRIDS[face].normal;
}

export function faceForNormal(normal: Vec3): Face {
  const found = FACE_ORDER.find((f) => {
    const n = FACE_GRIDS[f].normal;
    return n.x === normal.x && n.y === normal.y && n.z === normal.z;
  });
  if (!found) {
    throw new Error(`internal error: no face with normal ${JSON.stringify(normal)}`);
  }
  return found;
}

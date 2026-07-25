import type { Move, MoveBase } from 'cube-engine';

/**
 * Rendering-layer geometry, independently derived from the *public*
 * conventions documented in packages/cube-engine/README.md §1/§2/§6 (not
 * from engine internals — those stay unexported per ARCHITECTURE.md §3.4).
 * This is deliberately re-derived from the facelet string rather than from
 * cp/co/ep/eo/cc: `serialize()` is the one exhaustively property-tested
 * source of truth for "which color is where," including the corner
 * chirality subtlety Phase 1 found real bugs in. Building the scene from
 * facelets means rendering correctness rides on that already-proven logic
 * instead of re-deriving orientation math a second time.
 */

export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export const FACE_ORDER: readonly Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface FaceGrid {
  readonly normal: Vec3;
  readonly rowDir: Vec3;
  readonly colDir: Vec3;
}

// README.md §2 table: normal, row-0 (top) direction, col-0 (left) direction,
// each viewed from outside the face.
const FACE_GRIDS: Record<Face, FaceGrid> = {
  U: { normal: { x: 0, y: 1, z: 0 }, rowDir: { x: 0, y: 0, z: -1 }, colDir: { x: -1, y: 0, z: 0 } },
  D: { normal: { x: 0, y: -1, z: 0 }, rowDir: { x: 0, y: 0, z: 1 }, colDir: { x: -1, y: 0, z: 0 } },
  F: { normal: { x: 0, y: 0, z: 1 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: -1, y: 0, z: 0 } },
  B: { normal: { x: 0, y: 0, z: -1 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: 1, y: 0, z: 0 } },
  R: { normal: { x: 1, y: 0, z: 0 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: 0, y: 0, z: 1 } },
  L: { normal: { x: -1, y: 0, z: 0 }, rowDir: { x: 0, y: 1, z: 0 }, colDir: { x: 0, y: 0, z: -1 } },
};

/** Read access to a face's grid vectors (ARCHITECTURE.md-external consumers: touch input's swipe resolution). */
export function faceGrid(face: Face): FaceGrid {
  return FACE_GRIDS[face];
}

function axisFactor(index: number): number {
  return 1 - index; // row/col 0 -> +1, 1 -> 0, 2 -> -1
}

function addScaled(a: Vec3, s: number, b: Vec3): Vec3 {
  return { x: a.x + s * b.x, y: a.y + s * b.y, z: a.z + s * b.z };
}

/** World-space position of the cubie carrying the sticker at (face, row, col). */
export function faceletPosition(face: Face, row: number, col: number): Vec3 {
  const grid = FACE_GRIDS[face];
  return addScaled(
    addScaled(grid.normal, axisFactor(row), grid.rowDir),
    axisFactor(col),
    grid.colDir,
  );
}

function faceOf(index: number): Face {
  return FACE_ORDER[Math.floor(index / 9)]!;
}
function rowOf(index: number): number {
  return Math.floor((index % 9) / 3);
}
function colOf(index: number): number {
  return index % 3;
}

export interface CubieSticker {
  /** Physical outward-facing direction of this sticker on the cubie. */
  readonly face: Face;
  /** The sticker's color, expressed as its home-face letter. */
  readonly color: Face;
}

export interface Cubie {
  readonly position: Vec3;
  readonly stickers: readonly CubieSticker[];
}

function positionKey(p: Vec3): string {
  return `${p.x},${p.y},${p.z}`;
}

/** Groups a 54-char facelet string into the up-to-26 visible cubies. */
export function cubiesFromFacelets(facelets: string): readonly Cubie[] {
  const byPosition = new Map<string, { position: Vec3; stickers: CubieSticker[] }>();
  for (let i = 0; i < 54; i++) {
    const face = faceOf(i);
    const position = faceletPosition(face, rowOf(i), colOf(i));
    const key = positionKey(position);
    const sticker: CubieSticker = { face, color: facelets[i] as Face };
    const existing = byPosition.get(key);
    if (existing) {
      existing.stickers.push(sticker);
    } else {
      byPosition.set(key, { position, stickers: [sticker] });
    }
  }
  return [...byPosition.values()];
}

export type Axis = 'x' | 'y' | 'z';

interface MoveGenerator {
  readonly axis: Axis;
  readonly sign: 1 | -1;
  readonly affects: (p: Vec3) => boolean;
}

// README.md §6 table (Move | Axis | Sign): the rotation convention every
// renderer must reproduce so an animated turn spins the same direction the
// engine computed the resulting state in.
const MOVE_GENERATORS: Record<MoveBase, MoveGenerator> = {
  U: { axis: 'y', sign: -1, affects: (p) => p.y === 1 },
  D: { axis: 'y', sign: 1, affects: (p) => p.y === -1 },
  L: { axis: 'x', sign: 1, affects: (p) => p.x === -1 },
  R: { axis: 'x', sign: -1, affects: (p) => p.x === 1 },
  F: { axis: 'z', sign: -1, affects: (p) => p.z === 1 },
  B: { axis: 'z', sign: 1, affects: (p) => p.z === -1 },
  // Slice moves (docs/DECISIONS.md D-019) — must stay in exact lockstep
  // with packages/cube-engine/src/moveTables.ts's GENERATORS (same
  // drift-guard concern as the original 6+3, see cubeGeometry.test.ts).
  M: { axis: 'x', sign: 1, affects: (p) => p.x === 0 },
  E: { axis: 'y', sign: 1, affects: (p) => p.y === 0 },
  S: { axis: 'z', sign: -1, affects: (p) => p.z === 0 },
  x: { axis: 'x', sign: -1, affects: () => true },
  y: { axis: 'y', sign: -1, affects: () => true },
  z: { axis: 'z', sign: -1, affects: () => true },
};

export function moveAxis(base: MoveBase): Axis {
  return MOVE_GENERATORS[base].axis;
}

/**
 * Rotates a point by `angle` radians about a coordinate axis, following
 * the same right-hand-rule convention `Cube.tsx`'s per-frame animation
 * uses (README.md §6). Shared by the animation loop and by touch input's
 * swipe-direction resolution so there's exactly one rotation formula to
 * keep in sync with the engine's convention, not two independently
 * re-derived ones (see the MOVE_GENERATORS drift guard, docs/TASKS.md
 * Session 4).
 */
export function rotateAboutAxis(p: Vec3, axis: Axis, angle: number): Vec3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  if (axis === 'x') {
    return { x: p.x, y: p.y * cos - p.z * sin, z: p.y * sin + p.z * cos };
  }
  if (axis === 'y') {
    return { x: p.z * sin + p.x * cos, y: p.y, z: p.z * cos - p.x * sin };
  }
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos, z: p.z };
}

export function moveAffectsPosition(base: MoveBase, position: Vec3): boolean {
  return MOVE_GENERATORS[base].affects(position);
}

/**
 * Total visual rotation angle (radians) for a move, taking the shortest
 * path: a prime move spins opposite to its base quarter turn rather than
 * animating three quarter turns forward.
 */
export function turnAngle(move: Move): number {
  const quarter = (Math.PI / 2) * MOVE_GENERATORS[move.base].sign;
  if (move.suffix === '2') return quarter * 2;
  if (move.suffix === "'") return -quarter;
  return quarter;
}

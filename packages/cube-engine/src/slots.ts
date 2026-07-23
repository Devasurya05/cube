import type { Vec3 } from './geometry.js';
import { FACE_ORDER, faceletIndex, faceletPosition, type Face } from './faceGrid.js';

/**
 * Corner/edge/center slot tables, generated from `faceGrid.ts` rather than
 * hand-transcribed, so there is exactly one place where cube geometry is
 * defined. Each slot lists its facelet indices in a fixed canonical order
 * — that order is what makes orientation ("which canonical position is
 * the home sticker currently in") well-defined, and it must trace a
 * physically consistent rotational direction around the piece so that
 * "orientation" only ever expresses a genuine rotation, never a
 * reflection.
 *
 * For edges (2 facelets) any fixed order works — a 2-element swap is just
 * an edge flip, which is physically real. For corners (3 facelets), the
 * 8 corner positions split into two chirality classes by the sign of
 * x*y*z: U/D, F/B, R/L order traces a consistent clockwise-from-outside
 * direction for the x*y*z=+1 class, but is the *reverse* (a reflection,
 * not a rotation) for the x*y*z=-1 class — this was caught by a failing
 * round-trip test (see git history) and confirmed by re-deriving from
 * the same right-hand-rule cyclic pairing (x->y->z->x) used for the
 * move-table rotation formulas: flipping one axis sign flips chirality,
 * so the x*y*z=-1 class needs U/D, R/L, F/B order instead.
 */

function axisRank(face: Face, chirality: 1 | -1): 0 | 1 | 2 {
  if (face === 'U' || face === 'D') return 0;
  if (chirality === 1) {
    return face === 'F' || face === 'B' ? 1 : 2;
  }
  return face === 'R' || face === 'L' ? 1 : 2;
}

interface RawSlot {
  readonly position: Vec3;
  readonly facelets: readonly number[]; // sorted by (chirality-aware) axis rank
}

function collectSlots(nonZeroCount: number): RawSlot[] {
  const groups = new Map<
    string,
    { position: Vec3; entries: Array<{ facelet: number; face: Face }> }
  >();

  for (const face of FACE_ORDER) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const position = faceletPosition(face, row, col);
        const nonZero = [position.x, position.y, position.z].filter((c) => c !== 0).length;
        if (nonZero !== nonZeroCount) continue;
        const key = `${position.x},${position.y},${position.z}`;
        const facelet = faceletIndex(face, row, col);
        const existing = groups.get(key);
        if (existing) {
          existing.entries.push({ facelet, face });
        } else {
          groups.set(key, { position, entries: [{ facelet, face }] });
        }
      }
    }
  }

  return [...groups.values()].map(({ position, entries }) => {
    const chirality: 1 | -1 = position.x * position.y * position.z >= 0 ? 1 : -1;
    return {
      position,
      facelets: entries
        .slice()
        .sort((a, b) => axisRank(a.face, chirality) - axisRank(b.face, chirality))
        .map((e) => e.facelet),
    };
  });
}

function findSlot(slots: RawSlot[], position: Vec3): RawSlot {
  const found = slots.find(
    (s) =>
      s.position.x === position.x && s.position.y === position.y && s.position.z === position.z,
  );
  if (!found) {
    throw new Error(`internal error: no slot at ${JSON.stringify(position)}`);
  }
  return found;
}

const rawCorners = collectSlots(3);
const rawEdges = collectSlots(2);
const rawCenters = collectSlots(1);

// Canonical corner order: UFR, UFL, UBL, UBR, DFR, DFL, DBL, DBR
const CORNER_POSITIONS: Vec3[] = [
  { x: 1, y: 1, z: 1 },
  { x: -1, y: 1, z: 1 },
  { x: -1, y: 1, z: -1 },
  { x: 1, y: 1, z: -1 },
  { x: 1, y: -1, z: 1 },
  { x: -1, y: -1, z: 1 },
  { x: -1, y: -1, z: -1 },
  { x: 1, y: -1, z: -1 },
];
// Each name's letters are ordered per that corner's OWN chirality-aware
// axis rank (see the comment above `axisRank`) — U/D, then whichever of
// F/B or R/L is "rank 1" for that specific corner position. This is why
// 4 of these are not simply "read the position off left-to-right":
// UFL -> ULF, UBR -> URB, DFR -> DRF, DBL -> DLB (the other 4 corners
// have positive chirality, where U/D,F/B,R/L is already correct).
export const CORNER_NAMES = ['UFR', 'ULF', 'UBL', 'URB', 'DRF', 'DFL', 'DLB', 'DBR'] as const;

// Canonical edge order: UF, UR, UB, UL, FR, FL, BL, BR, DF, DR, DB, DL
const EDGE_POSITIONS: Vec3[] = [
  { x: 0, y: 1, z: 1 },
  { x: 1, y: 1, z: 0 },
  { x: 0, y: 1, z: -1 },
  { x: -1, y: 1, z: 0 },
  { x: 1, y: 0, z: 1 },
  { x: -1, y: 0, z: 1 },
  { x: -1, y: 0, z: -1 },
  { x: 1, y: 0, z: -1 },
  { x: 0, y: -1, z: 1 },
  { x: 1, y: -1, z: 0 },
  { x: 0, y: -1, z: -1 },
  { x: -1, y: -1, z: 0 },
];
export const EDGE_NAMES = [
  'UF',
  'UR',
  'UB',
  'UL',
  'FR',
  'FL',
  'BL',
  'BR',
  'DF',
  'DR',
  'DB',
  'DL',
] as const;

export interface Slot {
  readonly position: Vec3;
  readonly facelets: readonly number[];
}

export const CORNER_SLOTS: readonly Slot[] = CORNER_POSITIONS.map((p) => findSlot(rawCorners, p));
export const EDGE_SLOTS: readonly Slot[] = EDGE_POSITIONS.map((p) => findSlot(rawEdges, p));

// Centers follow FACE_ORDER (U, R, F, D, L, B) directly.
const CENTER_POSITIONS: Vec3[] = FACE_ORDER.map((face) => {
  switch (face) {
    case 'U':
      return { x: 0, y: 1, z: 0 };
    case 'D':
      return { x: 0, y: -1, z: 0 };
    case 'F':
      return { x: 0, y: 0, z: 1 };
    case 'B':
      return { x: 0, y: 0, z: -1 };
    case 'R':
      return { x: 1, y: 0, z: 0 };
    case 'L':
      return { x: -1, y: 0, z: 0 };
  }
});
export const CENTER_SLOTS: readonly Slot[] = CENTER_POSITIONS.map((p) => findSlot(rawCenters, p));

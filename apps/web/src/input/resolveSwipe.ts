import type { Move, MoveBase, MoveSuffix } from 'cube-engine';
import {
  moveAxis,
  rotateAboutAxis,
  turnAngle,
  type Axis,
  type FaceGrid,
  type Vec3,
} from '../scene/cubeGeometry';

const AXIS_TO_BASES: Record<Axis, { readonly pos: MoveBase; readonly neg: MoveBase }> = {
  x: { pos: 'R', neg: 'L' },
  y: { pos: 'U', neg: 'D' },
  z: { pos: 'F', neg: 'B' },
};

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function negate(v: Vec3): Vec3 {
  return { x: -v.x, y: -v.y, z: -v.z };
}

function dominantAxis(v: Vec3): Axis | null {
  if (v.x !== 0) return 'x';
  if (v.y !== 0) return 'y';
  if (v.z !== 0) return 'z';
  return null;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface ScreenDelta {
  readonly dx: number;
  readonly dy: number;
}

/**
 * Projects the touched face's 4 candidate swipe directions (±rowDir,
 * ±colDir — the only directions a straight-line swipe across a flat
 * sticker grid can mean) into 2D screen space via the camera, and returns
 * whichever one best matches the on-screen pointer delta. `projectToScreen`
 * is injected so this stays a pure, camera-agnostic function — the real
 * caller supplies one backed by `THREE.Vector3.project(camera)`.
 */
export function pickSwipeDirection3D(
  grid: FaceGrid,
  referencePoint: Vec3,
  screenDelta: ScreenDelta,
  projectToScreen: (world: Vec3) => ScreenPoint,
): Vec3 {
  const candidates: readonly Vec3[] = [
    grid.rowDir,
    negate(grid.rowDir),
    grid.colDir,
    negate(grid.colDir),
  ];

  const origin = projectToScreen(referencePoint);
  let best = candidates[0]!;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const tip = projectToScreen({
      x: referencePoint.x + candidate.x * 0.35,
      y: referencePoint.y + candidate.y * 0.35,
      z: referencePoint.z + candidate.z * 0.35,
    });
    const vx = tip.x - origin.x;
    const vy = tip.y - origin.y;
    const len = Math.hypot(vx, vy) || 1;
    const score = (vx / len) * screenDelta.dx + (vy / len) * screenDelta.dy;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

/**
 * Resolves a sticker swipe into a single discrete move (ARCHITECTURE.md
 * §7: "touch: swipe-on-sticker turns the corresponding face"). `touchedFaceNormal`
 * is the outward normal of the physical face plane the swipe started on;
 * `touchedCubiePosition` is that cubie's lattice position (each component
 * one of -1, 0, 1); `swipeDir` is the dominant swipe direction, already
 * resolved to one of the touched face's own rowDir/colDir (or their
 * negations) in world space by `pickSwipeDirection3D`.
 *
 * The turn axis is `touchedFaceNormal × swipeDir` (always exactly one
 * coordinate axis, since both inputs are axis-aligned unit vectors); which
 * of that axis's two faces (e.g. R vs L) is determined by the touched
 * cubie's own coordinate on that axis. A cubie with a zero coordinate on
 * the turn axis sits on a middle slice (M/E/S) — not reachable via any
 * outward-facing sticker with the current geometry, but returning `null`
 * here rather than assuming keeps this function honest if that ever
 * changes, since v1 has no slice moves (ARCHITECTURE.md §3.3).
 *
 * The plain/prime suffix is resolved by literally rotating the touched
 * cubie's position by each of that face's two quarter turns (reusing
 * `rotateAboutAxis`, the same formula the animation loop uses) and taking
 * whichever one's resulting displacement more closely matches the
 * observed swipe direction. Note this is *not* as simple as checking the
 * sign of one displacement and assuming the other is its negation: a
 * +90°/-90° rotation of the same point produces two displacements that
 * are always exactly perpendicular to each other (provably, for any
 * lattice point), never opposite — so both must be computed and compared.
 */
function displacementFor(base: MoveBase, suffix: MoveSuffix, position: Vec3): Vec3 {
  const rotated = rotateAboutAxis(position, moveAxis(base), turnAngle({ base, suffix }));
  return { x: rotated.x - position.x, y: rotated.y - position.y, z: rotated.z - position.z };
}

export function resolveSwipe(
  touchedFaceNormal: Vec3,
  touchedCubiePosition: Vec3,
  swipeDir: Vec3,
): Move | null {
  const axisVec = cross(touchedFaceNormal, swipeDir);
  const axis = dominantAxis(axisVec);
  if (axis === null) return null;

  const layerSign = touchedCubiePosition[axis];
  if (layerSign === 0) return null;

  const base = layerSign > 0 ? AXIS_TO_BASES[axis].pos : AXIS_TO_BASES[axis].neg;

  const plainDisplacement = displacementFor(base, undefined, touchedCubiePosition);
  const primeDisplacement = displacementFor(base, "'", touchedCubiePosition);
  const plainScore = dot(plainDisplacement, swipeDir);
  const primeScore = dot(primeDisplacement, swipeDir);

  // A piece already at the extreme lattice position in the swiped
  // direction (e.g. the back-top corner swiped "further back") has no
  // quarter turn that actually moves it that way — both candidates score
  // zero or negative. Dispatching the "least bad" of two wrong-feeling
  // turns would be more confusing than dispatching nothing, so this is
  // treated the same as an unreachable middle-layer swipe: no move.
  if (plainScore <= 0 && primeScore <= 0) return null;

  const suffix = plainScore >= primeScore ? undefined : ("'" as const);
  return { base, suffix };
}

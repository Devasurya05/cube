import type { Move, MoveBase } from 'cube-engine';
import { turnAngle, type Axis, type FaceGrid, type Vec3 } from '../scene/cubeGeometry';

const AXIS_TO_BASES: Record<Axis, { readonly pos: MoveBase; readonly neg: MoveBase }> = {
  x: { pos: 'R', neg: 'L' },
  y: { pos: 'U', neg: 'D' },
  z: { pos: 'F', neg: 'B' },
};

/**
 * A cubie with a zero coordinate on the turn axis sits on that axis's
 * middle slice — not a face turn at all, but exactly the M/E/S slice move
 * (docs/DECISIONS.md D-019) that shares the axis, following the same "M
 * follows L, E follows D, S follows F" sign convention `cubeGeometry.ts`'s
 * `MOVE_GENERATORS` already encodes. Before D-019 this case simply had no
 * move to resolve to (v1's grammar didn't have one) — see the Foundation
 * Completion Pass entry in docs/DECISIONS.md for how this closes what used
 * to be a real dead zone (every face-center sticker, and half of every
 * edge sticker's 4 candidate directions).
 */
const AXIS_TO_SLICE_BASE: Record<Axis, MoveBase> = { x: 'M', y: 'E', z: 'S' };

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
 * The exact instantaneous velocity direction of point `p` under a
 * positive-angle rotation about a coordinate `axis` — i.e. `axisUnit × p`,
 * the analytic derivative of `rotateAboutAxis(p, axis, θ)` at `θ = 0`
 * (hand-derived from that function's own sin/cos formulas; ±0 terms
 * dropped since `d(sin)/dθ = cos(0) = 1` and `d(cos)/dθ = -sin(0) = 0`).
 * This is what "which way is this point moving right now" means for a
 * point on a rotating rigid body — the correct physical quantity for
 * deciding plain vs. prime, and the reason this file no longer computes a
 * *net* full-quarter-turn displacement in this decision (see the module
 * doc comment on `resolveSwipe`).
 */
function axisTangent(axis: Axis, p: Vec3): Vec3 {
  if (axis === 'x') return { x: 0, y: -p.z, z: p.y };
  if (axis === 'y') return { x: p.z, y: 0, z: -p.x };
  return { x: -p.y, y: p.x, z: 0 };
}

/**
 * Resolves a sticker swipe into a single discrete move (ARCHITECTURE.md
 * §7: "touch: swipe-on-sticker turns the corresponding face").
 * `touchedFaceNormal` is the outward normal of the physical face plane the
 * swipe started on; `touchedCubiePosition` is that cubie's lattice
 * position (each component one of -1, 0, 1); `swipeDir` is the dominant
 * swipe direction, already resolved to one of the touched face's own
 * rowDir/colDir (or their negations) in world space by
 * `pickSwipeDirection3D`.
 *
 * The turn axis is `touchedFaceNormal × swipeDir` (always exactly one
 * coordinate axis, since both inputs are axis-aligned unit vectors).
 * Which base to turn is then decided **purely from sign**, never from a
 * scored/approximate comparison (Foundation Completion Pass — this is the
 * "resolve direction from drag sign" requirement the touch redesign was
 * built around): a positive coordinate on that axis picks the positive
 * face (R/U/F), negative picks the negative face (L/D/B), and — new since
 * D-019's slice moves — an exact zero picks that axis's slice move (M/E/S).
 * This alone eliminates what used to be the center-sticker dead zone (a
 * center's coordinate is always 0 on both candidate axes) and half of
 * every edge sticker's dead zone (an edge has exactly one zero
 * coordinate, previously unreachable, now the slice-move case).
 *
 * The plain/prime suffix used to be decided by rotating the touched
 * point by a full quarter turn each way and comparing the resulting *net*
 * displacement (a chord) against the swipe direction — but a chord across
 * 90° is a poor proxy for "which way did the user drag," and degenerates
 * exactly for a piece already at a lattice extreme (its two quarter-turn
 * destinations are both roughly *perpendicular* to the swipe that
 * initiated the turn, never aligned with it — this was the corner dead
 * zone). The fix is to compare the swipe against the point's
 * *instantaneous* rotation direction (`axisTangent`) instead of its net
 * destination — the correct proxy for "which way is this point moving
 * right now," and exactly what a continuous grab-and-follow drag visually
 * shows from the very first pixel of movement. Plain and prime tangents
 * are exact opposites of each other by construction (rotating one way vs.
 * the other at the same instant), so exactly one of the two is aligned
 * with any given non-degenerate swipe direction — there is no longer a
 * both-negative case to reject, which is what makes every sticker
 * resolvable in all 4 candidate directions now (verified exhaustively in
 * resolveSwipe.test.ts).
 */
export function resolveSwipe(
  touchedFaceNormal: Vec3,
  touchedCubiePosition: Vec3,
  swipeDir: Vec3,
): Move | null {
  const axisVec = cross(touchedFaceNormal, swipeDir);
  const axis = dominantAxis(axisVec);
  if (axis === null) return null;

  const layerSign = touchedCubiePosition[axis];
  const base =
    layerSign === 0
      ? AXIS_TO_SLICE_BASE[axis]
      : layerSign > 0
        ? AXIS_TO_BASES[axis].pos
        : AXIS_TO_BASES[axis].neg;

  // MOVE_GENERATORS[base].sign, recovered via turnAngle rather than a
  // second import, so this file has exactly one source of truth for each
  // base's rotation convention (turnAngle/moveAxis, already re-derived
  // from cube-engine's public rotation table — see cubeGeometry.ts).
  const plainSign = Math.sign(turnAngle({ base, suffix: undefined }));
  const tangent = axisTangent(axis, touchedCubiePosition);
  const plainTangent = plainSign >= 0 ? tangent : negate(tangent);

  const score = dot(plainTangent, swipeDir);
  return { base, suffix: score >= 0 ? undefined : ("'" as const) };
}

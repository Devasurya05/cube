import type { Move, MoveBase, MoveSuffix } from 'cube-engine';
import { turnAngle, type Axis, type Vec3 } from './cubeGeometry';

/**
 * The signed angle (radians) of point `p`, projected onto the plane
 * perpendicular to `axis`, using whichever of the two in-plane coordinates
 * makes a positive-`θ` `rotateAboutAxis(p, axis, θ)` rotation increase
 * this angle — i.e. the inverse of `rotateAboutAxis`'s own parametrization
 * for that axis. Hand-derived per axis directly from `rotateAboutAxis`'s
 * sin/cos formulas (3D rotation matrices don't cycle through x/y/z with
 * uniform handedness — the y-axis case is the well-known "middle axis"
 * exception, which is why this isn't one cyclic formula) and cross
 * -checked numerically against the real `rotateAboutAxis` function in
 * `dragTurn.test.ts` rather than trusted on the derivation alone.
 * Undefined (returns 0, arbitrarily) at the exact axis line (radius 0) —
 * callers must not feed it a point sitting on the axis itself.
 */
export function angleAtPointOnAxis(axis: Axis, p: Vec3): number {
  if (axis === 'x') return Math.atan2(p.z, p.y);
  if (axis === 'y') return Math.atan2(p.x, p.z);
  return Math.atan2(p.y, p.x);
}

/** Normalizes an angle difference to (-π, π] so a wraparound (e.g. -179° to 179°) reads as a small step, not a near-full revolution. */
export function normalizeAngleDelta(delta: number): number {
  let d = delta % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Clamps a live drag angle's magnitude to at most a quarter turn (±90°) — a physical "soft stop" so the layer never visually spins past where a single quarter-turn move could land, no matter how far the pointer keeps moving. */
export function clampLiveAngle(rawAngle: number): number {
  const max = Math.PI / 2;
  return Math.max(-max, Math.min(max, rawAngle));
}

/** The sign `rotateAboutAxis(p, moveAxis(base), θ)` uses for `base`'s *plain* form — i.e. whether a positive θ (per `angleAtPointOnAxis`'s convention) is `base`'s plain turn (+1) or its prime turn (-1). */
export function plainSignFor(base: MoveBase): 1 | -1 {
  return Math.sign(turnAngle({ base, suffix: undefined })) as 1 | -1;
}

const COMMIT_ANGLE_THRESHOLD = Math.PI / 4; // 45° — half of a quarter turn
// A quarter turn (π/2) covered in ~150ms reads as a deliberate flick, not
// a slow drag that merely happened to cross the commit threshold — chosen
// as a round, generous number (a real fast flick is usually well under
// 150ms) rather than derived from any measurement, consistent with this
// project's practice of flagging tuned-not-measured constants (D-020).
const FLICK_VELOCITY_RAD_PER_MS = Math.PI / 2 / 150;

export interface DragCommitInput {
  /** The live angle (already clamped) at release. */
  readonly angle: number;
  /** Angular velocity (radians/ms) over the last recorded pointermove segment before release. */
  readonly velocity: number;
}

export type DragCommitDecision =
  { readonly commit: false } | { readonly commit: true; readonly suffix: MoveSuffix };

/**
 * Decides whether a released drag commits to a move or springs back, and
 * if it commits, which plain/prime suffix — from the drag's own sign, per
 * the Foundation Completion Pass brief ("resolve direction purely from
 * drag sign, not displacement-alignment scoring"). Commits either when the
 * accumulated angle passed the halfway mark, or on a fast flick regardless
 * of how far the angle got (a real cube responds to a sharp flick even
 * before the layer has visibly moved far) — never a double turn (`2`) via
 * drag, matching the pre-existing touch semantics.
 */
export function decideDragCommit(base: MoveBase, input: DragCommitInput): DragCommitDecision {
  const plainSign = plainSignFor(base);
  const pastThreshold = Math.abs(input.angle) >= COMMIT_ANGLE_THRESHOLD;
  const isFlick = Math.abs(input.velocity) >= FLICK_VELOCITY_RAD_PER_MS;

  if (!pastThreshold && !isFlick) return { commit: false };

  // A flick with a very small (or zero) accumulated angle still has a
  // direction — its own sign — even though the angle itself doesn't; the
  // angle's sign is used whenever it's non-negligible (the ordinary case),
  // falling back to the flick's own sign only when the angle is too small
  // to trust (e.g. a near-instant flick caught after only one pointermove).
  const decidingSign =
    Math.abs(input.angle) > 1e-6 ? Math.sign(input.angle) : Math.sign(input.velocity);
  const suffix: MoveSuffix = decidingSign === plainSign ? undefined : "'";
  return { commit: true, suffix };
}

/** The Move a commit decision resolves to, given the base locked in at drag-start. */
export function commitMove(base: MoveBase, decision: DragCommitDecision): Move | null {
  if (!decision.commit) return null;
  return { base, suffix: decision.suffix };
}

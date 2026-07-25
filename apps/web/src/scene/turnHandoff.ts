/**
 * One-shot handoff from a live drag gesture (`useStickerDragGesture.ts`) to
 * the moveLog-driven settle animation (`useTurnAnimation.ts`). A committed
 * drag has usually already visually rotated its layer partway through the
 * turn during its live-follow phase — recording that angle here lets the
 * settle animation that plays once the move lands in the store continue
 * smoothly from wherever the drag left off, instead of snapping back to 0
 * and replaying the whole turn (a real, visible double-rotation glitch the
 * naive version of this integration would otherwise produce).
 *
 * Deliberately not reactive state (no Zustand, no React state) — this is a
 * transient, single-use handoff between two pieces of the same rendering
 * layer, consumed at most once per dispatched move and immediately
 * discarded. Keyed by the moveLog `seq` the handoff is *for* (not by move
 * identity) so a second same-shaped move queued shortly after can never
 * accidentally consume a stale handoff meant for an earlier one.
 */
let pending: { readonly seq: number; readonly angle: number } | null = null;

export function setPendingTurnStartAngle(seq: number, angle: number): void {
  pending = { seq, angle };
}

/** Returns the recorded start angle for `seq` and clears it; 0 (the ordinary case — no live drag preceded this move) if nothing is pending for it. */
export function consumePendingTurnStartAngle(seq: number): number {
  if (pending !== null && pending.seq === seq) {
    const angle = pending.angle;
    pending = null;
    return angle;
  }
  return 0;
}

/** Test-only: clears any pending handoff so tests don't leak state into each other. */
export function _resetTurnHandoffForTests(): void {
  pending = null;
}

import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { createSolvedState, type CubeState } from 'cube-engine';
import { newMoveLogEntriesSince, useCubeStore, type MoveLogEntry } from '../store/cubeStore';
import { useReducedMotion } from '../store/settingsStore';
import { moveAffectsPosition, moveAxis, turnAngle, type Axis, type Vec3 } from './cubeGeometry';
import { consumePendingTurnStartAngle } from './turnHandoff';

const BASE_DURATION_MS = 90;
const MIN_DURATION_MS = 30;

/**
 * ARCHITECTURE.md §5 (D-020): default 90 ms, compressing (halving per
 * queued turn beyond 1, floor 30 ms) so a burst of input never makes the
 * render queue grow unboundedly behind the logical state. Tuned down from
 * the original 120 ms/compress-beyond-2 (Session 11 polish pass): a single
 * deliberate turn stays comfortably in the range a brisk physical turn
 * takes (~80-150 ms), while back-to-back input compresses one queued turn
 * sooner, so realistic mid-speedcubing cadences (5-8 TPS) don't spend their
 * *entire* solve animating at the slower end of that range before
 * compression has a chance to catch up.
 */
export function turnDurationMs(queueLengthAtStart: number): number {
  const over = Math.max(0, queueLengthAtStart - 1);
  return Math.max(MIN_DURATION_MS, BASE_DURATION_MS / 2 ** over);
}

/**
 * The full-turn duration a queue depth of `queuedDuration` would normally
 * get, scaled down by how much of the turn is *already done* — a live
 * drag gesture (scene/useStickerDragGesture.ts) that committed after
 * rotating a layer 80% of the way to its target should only need ~20% of
 * the normal settle time to finish, not the full duration all over again
 * (which would visually look like the turn suddenly slowed to a crawl
 * right when the user let go). `startAngle`/`totalAngle` share a sign in
 * the ordinary case (the drag was tracking toward the direction it
 * committed in); a same-sign, smaller-magnitude `startAngle` shortens the
 * duration proportionally, floored at `MIN_DURATION_MS` so a
 * near-complete handoff never rounds down to an instant, jarring snap.
 * Any other relationship (no handoff, i.e. `startAngle` 0; or the rare
 * opposite-sign case, e.g. a spring-back that was immediately
 * re-committed the other way) safely falls back to the full duration.
 */
export function settleDurationMs(
  queuedDurationMs: number,
  startAngle: number,
  totalAngle: number,
): number {
  const remainingFraction =
    totalAngle !== 0 ? Math.min(1, Math.max(0, 1 - startAngle / totalAngle)) : 1;
  return Math.max(MIN_DURATION_MS, queuedDurationMs * remainingFraction);
}

/**
 * Ease-out cubic: fast start, decelerating finish — the shape a flicked
 * physical layer actually takes (force applied at the start, settling into
 * the quarter-turn detent), and a deliberate replacement for the previous
 * plain-linear (constant angular velocity) interpolation, which read as
 * mechanical rather than physical (Session 11 polish pass, Part 6 of the
 * preceding audit). Pure and independently unit-tested — see
 * useTurnAnimation.test.ts.
 */
export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

export interface ActiveLayer {
  readonly axis: Axis;
  readonly affects: (p: Vec3) => boolean;
}

export interface TurnAnimationResult {
  /** The settled state the renderer should currently draw (lags the store during an in-flight turn). */
  readonly displayState: CubeState;
  /** Non-null while a turn is animating; null when idle. */
  readonly activeLayer: ActiveLayer | null;
  /** Current signed angle (radians) of the active layer. Mutated every frame without React state. */
  readonly angleRef: React.MutableRefObject<number>;
}

interface RunningTurn {
  readonly entry: MoveLogEntry;
  readonly axis: Axis;
  /** Usually 0 (a fresh turn). Nonzero when a live drag gesture already
   * rotated this layer partway before committing — see turnHandoff.ts. */
  readonly startAngle: number;
  readonly totalAngle: number;
  readonly affects: (p: Vec3) => boolean;
  readonly duration: number;
  elapsedMs: number;
}

/**
 * Consumes the store's append-only moveLog (ARCHITECTURE.md §5: "Logical
 * state leads, animation follows"). The store has already applied every
 * move; this hook only decides what the scene shows while catching up,
 * without ever calling applyMove itself — it just reads before/after
 * snapshots the store already computed.
 */
export function useTurnAnimation(): TurnAnimationResult {
  const moveLog = useCubeStore((s) => s.moveLog);
  const liveCubeState = useCubeStore((s) => s.cubeState);
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const consumedSeqRef = useRef(-1);
  const queueRef = useRef<MoveLogEntry[]>([]);
  const runningRef = useRef<RunningTurn | null>(null);
  const angleRef = useRef(0);

  const [displayState, setDisplayState] = useState<CubeState>(createSolvedState());
  const [activeLayer, setActiveLayer] = useState<ActiveLayer | null>(null);

  useEffect(() => {
    const newEntries = newMoveLogEntriesSince(moveLog, consumedSeqRef.current);
    if (newEntries.length === 0) return;
    queueRef.current.push(...newEntries);
    consumedSeqRef.current = newEntries[newEntries.length - 1]!.seq;
  }, [moveLog]);

  // Mirror the live state directly whenever nothing is animating or queued
  // (initial mount, and any programmatic state change outside dispatchMove).
  useEffect(() => {
    if (runningRef.current === null && queueRef.current.length === 0) {
      setDisplayState(liveCubeState);
    }
  }, [liveCubeState]);

  useFrame((_, delta) => {
    if (runningRef.current === null) {
      const next = queueRef.current.shift();
      if (!next) return;

      if (reducedMotionRef.current) {
        setDisplayState(next.after);
        return; // stays idle; next queued entry (if any) picked up next frame
      }

      const affectsFn = (p: Vec3) => moveAffectsPosition(next.move.base, p);
      const totalAngle = turnAngle(next.move);
      // A live drag gesture (scene/useStickerDragGesture.ts) may have
      // already rotated this exact layer partway through the turn before
      // committing it — startAngle continues the settle animation from
      // there instead of snapping back to 0. 0 in the ordinary case
      // (keyboard/gamepad input, or no matching handoff was recorded).
      const startAngle = consumePendingTurnStartAngle(next.seq);
      const duration = settleDurationMs(
        turnDurationMs(queueRef.current.length + 1),
        startAngle,
        totalAngle,
      );
      angleRef.current = startAngle;
      runningRef.current = {
        entry: next,
        axis: moveAxis(next.move.base),
        startAngle,
        totalAngle,
        affects: affectsFn,
        duration,
        elapsedMs: 0,
      };
      setActiveLayer({ axis: runningRef.current.axis, affects: affectsFn });
      return;
    }

    const running = runningRef.current;
    running.elapsedMs += delta * 1000;
    const progress = Math.min(1, running.elapsedMs / running.duration);
    angleRef.current =
      running.startAngle + (running.totalAngle - running.startAngle) * easeOutCubic(progress);

    if (progress >= 1) {
      setDisplayState(running.entry.after);
      setActiveLayer(null);
      runningRef.current = null;
    }
  });

  return { displayState, activeLayer, angleRef };
}

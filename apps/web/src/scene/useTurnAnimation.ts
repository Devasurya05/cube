import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { createSolvedState, type CubeState } from 'cube-engine';
import { useCubeStore, type MoveLogEntry } from '../store/cubeStore';
import { useReducedMotion } from '../store/settingsStore';
import { moveAffectsPosition, moveAxis, turnAngle, type Axis, type Vec3 } from './cubeGeometry';

const BASE_DURATION_MS = 120;
const MIN_DURATION_MS = 30;

/**
 * ARCHITECTURE.md §5: default 120 ms, compressing (halving per queued turn
 * beyond 2, floor 30 ms) so a burst of input never makes the render queue
 * grow unboundedly behind the logical state.
 */
function turnDurationMs(queueLengthAtStart: number): number {
  const over = Math.max(0, queueLengthAtStart - 2);
  return Math.max(MIN_DURATION_MS, BASE_DURATION_MS / 2 ** over);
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
    const newEntries = moveLog.filter((e) => e.seq > consumedSeqRef.current);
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
      const duration = turnDurationMs(queueRef.current.length + 1);
      angleRef.current = 0;
      runningRef.current = {
        entry: next,
        axis: moveAxis(next.move.base),
        totalAngle: turnAngle(next.move),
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
    angleRef.current = running.totalAngle * progress;

    if (progress >= 1) {
      setDisplayState(running.entry.after);
      setActiveLayer(null);
      runningRef.current = null;
    }
  });

  return { displayState, activeLayer, angleRef };
}

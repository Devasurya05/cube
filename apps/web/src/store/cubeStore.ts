import { create } from 'zustand';
import {
  applyMove,
  createSolvedState,
  generateScramble,
  type CubeState,
  type Move,
} from 'cube-engine';

/**
 * One dispatched move, with the settled states immediately before and after
 * it. The animation layer (apps/web/src/scene) reads `before`/`after` to
 * know exactly what to interpolate for that turn — it never calls
 * `applyMove` itself (ARCHITECTURE.md §5: the renderer is a pure observer).
 */
export interface MoveLogEntry {
  readonly seq: number;
  readonly move: Move;
  readonly before: CubeState;
  readonly after: CubeState;
}

// Bounds moveLog memory for long sessions. Comfortably above any queue depth
// a real input burst or the Phase 2 100-move scripted replay produces — the
// animation layer only ever needs recently-appended, not-yet-consumed
// entries, so trimming the oldest ones is safe once the log outgrows this.
const MOVE_LOG_CAP = 512;

/**
 * Every `moveLog` entry with `seq` strictly greater than `sinceSeq`, in
 * order. The one piece of logic both of `moveLog`'s independent consumers
 * need — scene/useTurnAnimation.ts (which entries to animate next) and
 * timer/timerStore.ts (which entries to record as MOVE events) — each
 * used to hand-roll this same filter separately. Shared here so there's
 * exactly one definition of "what counts as a new entry."
 */
export function newMoveLogEntriesSince(
  moveLog: readonly MoveLogEntry[],
  sinceSeq: number,
): readonly MoveLogEntry[] {
  return moveLog.filter((e) => e.seq > sinceSeq);
}

interface CubeStoreState {
  readonly cubeState: CubeState;
  readonly moveLog: readonly MoveLogEntry[];
  readonly nextSeq: number;
  dispatchMove: (move: Move) => void;
  dispatchAlg: (moves: readonly Move[]) => void;
  scramble: (seed: number, length?: number) => void;
  reset: () => void;
}

export const useCubeStore = create<CubeStoreState>((set, get) => ({
  cubeState: createSolvedState(),
  moveLog: [],
  nextSeq: 0,

  dispatchMove: (move) => {
    const { cubeState: before, nextSeq, moveLog } = get();
    const after = applyMove(before, move);
    const entry: MoveLogEntry = { seq: nextSeq, move, before, after };
    const nextLog = [...moveLog, entry].slice(-MOVE_LOG_CAP);
    set({ cubeState: after, moveLog: nextLog, nextSeq: nextSeq + 1 });
  },

  dispatchAlg: (moves) => {
    for (const move of moves) {
      get().dispatchMove(move);
    }
  },

  scramble: (seed, length) => {
    const options =
      length === undefined
        ? ({ type: 'random-move', seed } as const)
        : ({ type: 'random-move', seed, length } as const);
    get().dispatchAlg(generateScramble(options));
  },

  // nextSeq is deliberately NOT reset to 0 here: the animation layer
  // (useTurnAnimation) tracks a private high-water mark of consumed seq
  // values that outlives a reset (Cube stays mounted across it). If seq
  // restarted at 0, moves dispatched after a reset would compare as
  // "already consumed" and silently skip their animation until seq
  // climbed back past the old mark. Keeping seq globally monotonic for
  // the store's lifetime avoids that collision entirely.
  reset: () => set({ cubeState: createSolvedState(), moveLog: [] }),
}));

import type { Move } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';

/**
 * The single gate every real input method (keyboard, gamepad, touch/mouse)
 * goes through before turning the cube. Centralizes the
 * `settingsStore.inputSuppressed` check that used to be duplicated
 * independently at each call site — that duplication is exactly how touch
 * input shipped in Phase 4 without the check at all (see
 * docs/TASKS.md Session 9), and having three separate copies of a one-line
 * guard is the kind of thing a future input method (e.g. the planned touch
 * redesign) can just as easily forget again.
 *
 * Deliberate, app-initiated moves (scrambling, resetting) are NOT routed
 * through here — they call `useCubeStore`'s `dispatchMove`/`dispatchAlg`
 * directly and are unaffected by `inputSuppressed`, which exists
 * specifically to gate moves attributed to a live user input event
 * (ARCHITECTURE.md §4.1: no MOVE event before TIMER_STARTED).
 */
export function dispatchMoveFromInput(move: Move): void {
  if (useSettingsStore.getState().inputSuppressed) return;
  useCubeStore.getState().dispatchMove(move);
}

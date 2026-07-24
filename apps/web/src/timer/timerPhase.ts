export type TimerPhase = 'idle' | 'inspecting' | 'armed' | 'running' | 'stopped';

export type TimerAction =
  | { readonly type: 'HOLD_START' }
  | { readonly type: 'HOLD_THRESHOLD_REACHED' }
  | { readonly type: 'RELEASE' }
  | { readonly type: 'STOP_KEY' };

/**
 * Pure phase transitions for the WCA-style timer flow (ARCHITECTURE.md §8):
 * hold the arm key >= 300ms to arm, release to start, a dedicated stop key
 * to stop while running. This module knows only about phase — it has no
 * idea a SolveAttempt or event log exists. All side effects (creating an
 * attempt, appending events, reading the clock) live in timerStore.ts,
 * which calls `nextPhase` and reacts to the result. Classifying a raw
 * keyboard event into one of these actions (e.g. "Space during `running`
 * means STOP_KEY, not HOLD_START") is `useTimerKeys.ts`'s job, not this
 * module's — see ARCHITECTURE.md §7/§8 interplay: move keys always turn
 * the cube and never reach this reducer at all.
 */
export function nextPhase(current: TimerPhase, action: TimerAction): TimerPhase {
  switch (action.type) {
    case 'HOLD_START':
      // Starting a fresh hold from idle or a shown result begins a new
      // attempt; repeating the hold while already inspecting is a no-op
      // self-loop (keeps the same in-progress attempt/inspection window).
      // From 'armed' or 'running' this is a no-op — a stray HOLD_START
      // there (e.g. Space held again mid-solve) has no defined effect here.
      if (current === 'idle' || current === 'stopped' || current === 'inspecting') {
        return 'inspecting';
      }
      return current;

    case 'HOLD_THRESHOLD_REACHED':
      return current === 'inspecting' ? 'armed' : current;

    case 'RELEASE':
      // Released after clearing the hold threshold: start the solve.
      if (current === 'armed') return 'running';
      // Released before the threshold: cancel the arm attempt, stay ready
      // for another hold — the in-progress attempt/inspection is untouched.
      return current;

    case 'STOP_KEY':
      return current === 'running' ? 'stopped' : current;

    default:
      return current;
  }
}

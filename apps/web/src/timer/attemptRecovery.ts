import type { AnyAttemptEvent } from 'cube-engine';
import { getInProgressAttempts, putAttempt } from '../persistence/attemptsRepo';

/**
 * On startup, any attempt still marked 'in-progress' means the app closed
 * or reloaded mid-solve — timer/timerStore.ts only ever leaves that status
 * behind between TIMER_STARTED and a clean stopTimer() finalize. Finalizes
 * each one as ATTEMPT_ABORTED rather than leaving it dangling or letting it
 * surface as a phantom result (ROADMAP.md Phase 4). ARCHITECTURE.md §4.1's
 * append-only rule means the existing events are appended to, never
 * rewritten. Returns how many attempts were recovered, for logging/tests.
 */
export async function recoverAbortedAttempts(): Promise<number> {
  const inProgress = await getInProgressAttempts();
  for (const attempt of inProgress) {
    const lastEvent = attempt.events[attempt.events.length - 1];
    const abortedEvent: AnyAttemptEvent = {
      id: crypto.randomUUID(),
      type: 'ATTEMPT_ABORTED',
      t: lastEvent ? lastEvent.t : 0,
      payload: {},
    };
    await putAttempt({
      ...attempt,
      events: [...attempt.events, abortedEvent],
      status: 'aborted',
    });
  }
  return inProgress.length;
}

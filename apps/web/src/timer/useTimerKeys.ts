import { useEffect } from 'react';
import { isTextInputFocused } from '../input/useKeyboardInput';
import { useTimerStore } from './timerStore';

const ARM_KEY = ' ';
// Dedicated timer-control keys: Space always arms/releases; while running,
// any of these three stop the timer. Move keys (R, U', ...) never reach
// this hook's dispatch at all — they always just turn the cube, handled
// entirely by input/useKeyboardInput.ts, independent of timer phase.
const STOP_KEYS: ReadonlySet<string> = new Set([' ', 'Enter', 'Escape']);
const HOLD_THRESHOLD_MS = 300;

/**
 * Keyboard control for the WCA-style timer (ARCHITECTURE.md §8): hold Space
 * >= 300ms to arm, release to start: a dedicated stop key (Space/Enter/
 * Escape) stops while running. Deliberately independent of
 * `settingsStore.inputSuppressed` — that flag gates cube *moves*, but this
 * hook's own keys must keep working precisely during the phases
 * (inspecting/armed) where move input is suppressed.
 */
export function useTimerKeys(): void {
  useEffect(() => {
    let holdTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let holding = false;

    function clearHoldTimeout(): void {
      if (holdTimeoutId !== null) {
        clearTimeout(holdTimeoutId);
        holdTimeoutId = null;
      }
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.repeat) return;
      if (isTextInputFocused()) return;

      if (useTimerStore.getState().phase === 'running') {
        if (STOP_KEYS.has(event.key)) {
          event.preventDefault();
          useTimerStore.getState().stopTimer();
        }
        return;
      }

      if (event.key === ARM_KEY && !holding) {
        event.preventDefault();
        holding = true;
        useTimerStore.getState().beginHold();
        holdTimeoutId = setTimeout(() => {
          holdTimeoutId = null;
          useTimerStore.getState().holdThresholdReached();
        }, HOLD_THRESHOLD_MS);
      }
    }

    function handleKeyUp(event: KeyboardEvent): void {
      if (event.key !== ARM_KEY || !holding) return;
      holding = false;
      clearHoldTimeout();
      useTimerStore.getState().releaseHold();
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      clearHoldTimeout();
    };
  }, []);
}

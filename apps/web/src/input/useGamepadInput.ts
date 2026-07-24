import { useEffect, useRef } from 'react';
import type { Move } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { BUTTON_TO_MOVE_ID } from './gamepadBindings';
import { moveFromId } from './moveIds';

function gamepadApiAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
}

function anyGamepadConnected(): boolean {
  return Array.from(navigator.getGamepads()).some((pad) => pad !== null);
}

/**
 * Gamepad button-to-move input (ARCHITECTURE.md §7 / D-015). The Gamepad
 * API has no "button pressed" event — polling is the only way to detect
 * state changes — but ROADMAP.md Phase 3 requires "no polling overhead
 * beyond a single connection check" when nothing is connected, so the
 * per-frame `requestAnimationFrame` poll only runs while at least one
 * gamepad is actually connected, started/stopped by the
 * `gamepadconnected`/`gamepaddisconnected` events (plus one check on
 * mount, since not every browser fires `gamepadconnected` for a pad that
 * was already connected before the page loaded).
 */
export function useGamepadInput(): void {
  const dispatchMove = useCubeStore((s) => s.dispatchMove);
  const dispatchMoveRef = useRef(dispatchMove);
  dispatchMoveRef.current = dispatchMove;

  useEffect(() => {
    if (!gamepadApiAvailable()) return;

    let rafId: number | null = null;
    // Per-gamepad-index set of currently-held button indices, so a move
    // dispatches once per press (the low->high transition), not once per
    // polled frame for as long as the button stays held.
    const heldButtons = new Map<number, ReadonlySet<number>>();

    function poll(): void {
      if (!useSettingsStore.getState().inputSuppressed) {
        for (const pad of navigator.getGamepads()) {
          if (!pad) continue;
          const previouslyHeld = heldButtons.get(pad.index) ?? new Set<number>();
          const nowHeld = new Set<number>();
          pad.buttons.forEach((button, index) => {
            if (!button.pressed) return;
            nowHeld.add(index);
            if (previouslyHeld.has(index)) return;
            const moveId = BUTTON_TO_MOVE_ID.get(index);
            const move: Move | undefined = moveId ? moveFromId(moveId) : undefined;
            if (move) dispatchMoveRef.current(move);
          });
          heldButtons.set(pad.index, nowHeld);
        }
      }
      rafId = requestAnimationFrame(poll);
    }

    function startPolling(): void {
      if (rafId === null) rafId = requestAnimationFrame(poll);
    }

    function stopPollingIfNoneConnected(): void {
      if (!anyGamepadConnected() && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
        heldButtons.clear();
      }
    }

    window.addEventListener('gamepadconnected', startPolling);
    window.addEventListener('gamepaddisconnected', stopPollingIfNoneConnected);

    if (anyGamepadConnected()) startPolling();

    return () => {
      window.removeEventListener('gamepadconnected', startPolling);
      window.removeEventListener('gamepaddisconnected', stopPollingIfNoneConnected);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);
}

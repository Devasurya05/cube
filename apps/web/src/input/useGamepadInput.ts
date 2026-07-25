import { useEffect } from 'react';
import type { Move } from 'cube-engine';
import { dispatchMoveFromInput } from './dispatchMoveFromInput';
import { DEFAULT_GAMEPAD_BINDINGS, MODIFIER_BUTTON } from './gamepadBindings';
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
  useEffect(() => {
    if (!gamepadApiAvailable()) return;

    let rafId: number | null = null;
    // Per-gamepad-index set of currently-held button indices, so a move
    // dispatches once per press (the low->high transition), not once per
    // polled frame for as long as the button stays held.
    const heldButtons = new Map<number, ReadonlySet<number>>();

    function poll(): void {
      // Held-button bookkeeping always runs, regardless of
      // settingsStore.inputSuppressed — only the actual dispatch is gated,
      // via dispatchMoveFromInput, same as keyboard input. This keeps
      // `heldButtons` accurate across a suppressed window (e.g. a button
      // held through inspection into the running phase is still correctly
      // recognized as "already held," not a fresh press) without the
      // suppression check needing its own bespoke bookkeeping path here.
      for (const pad of navigator.getGamepads()) {
        if (!pad) continue;
        const previouslyHeld = heldButtons.get(pad.index) ?? new Set<number>();
        const nowHeld = new Set<number>();
        // Read once per pad per frame: which move a non-modifier button
        // produces (plain or, if defined, the modified variant) depends
        // on whether MODIFIER_BUTTON is held *at the moment* the other
        // button transitions to pressed — same as Shift+key on a
        // keyboard. The modifier itself is tracked (for consistency) but
        // never looked up for its own dispatch, below.
        const modifierHeld = pad.buttons[MODIFIER_BUTTON]?.pressed ?? false;
        pad.buttons.forEach((button, index) => {
          if (!button.pressed) return;
          nowHeld.add(index);
          if (index === MODIFIER_BUTTON) return; // pure modifier — never dispatches by itself
          if (previouslyHeld.has(index)) return;
          const binding = DEFAULT_GAMEPAD_BINDINGS.get(index);
          const moveId = modifierHeld
            ? (binding?.modified ?? binding?.unmodified)
            : binding?.unmodified;
          const move: Move | undefined = moveId ? moveFromId(moveId) : undefined;
          if (move) dispatchMoveFromInput(move);
        });
        heldButtons.set(pad.index, nowHeld);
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

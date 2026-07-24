import { useEffect } from 'react';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { useKeybindStore, moveIdForKey } from './keybindStore';
import { moveFromId } from './moveIds';

/** Exported for timer/useTimerKeys.ts, which needs the identical text-input-focus suppression rule for its own always-on Space/Enter/Escape listener. */
export function isTextInputFocused(): boolean {
  const el = document.activeElement;
  if (el === null) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable;
}

/**
 * Wires keyboard keydown events to move dispatch (ARCHITECTURE.md §7).
 * Mount once near the app root. Suppressed while a text input is focused
 * or while `settingsStore.inputSuppressed` is set (the hook Phase 4's
 * timer will use during inspection/armed states).
 */
export function useKeyboardInput(): void {
  const dispatchMove = useCubeStore((s) => s.dispatchMove);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      // Ignore OS key-repeat: a held key must turn the face once, not
      // flood the move log for as long as it's held down.
      if (event.repeat) return;
      if (useSettingsStore.getState().inputSuppressed) return;
      if (isTextInputFocused()) return;

      const id = moveIdForKey(useKeybindStore.getState().bindings, event.key);
      if (id === undefined) return;
      const move = moveFromId(id);
      if (move === undefined) return;

      event.preventDefault();
      dispatchMove(move);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dispatchMove]);
}

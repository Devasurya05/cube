import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isSolved } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { useKeybindStore } from './keybindStore';
import { useKeyboardInput } from './useKeyboardInput';

function pressKey(key: string, opts: Partial<KeyboardEventInit> = {}): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opts }),
  );
}

// `renderHook` isn't auto-unmounted between tests here (RTL's automatic
// cleanup needs Vitest's `globals: true`, which this project deliberately
// doesn't enable — see vite.config.ts). Without an explicit unmount, each
// test's `window.addEventListener('keydown', ...)` would leak into the
// next test and multiply how many times a single keypress dispatches.
let unmount: (() => void) | undefined;

function mountKeyboardInput(): void {
  ({ unmount } = renderHook(() => useKeyboardInput()));
}

afterEach(() => {
  unmount?.();
  unmount = undefined;
});

beforeEach(() => {
  useCubeStore.getState().reset();
  useKeybindStore.getState().resetToDefault();
  useSettingsStore.getState().setInputSuppressed(false);
  document.body.innerHTML = '';
});

describe('useKeyboardInput', () => {
  it('dispatches the bound move for a plain keydown', () => {
    mountKeyboardInput();
    pressKey('u');
    expect(isSolved(useCubeStore.getState().cubeState)).toBe(false);
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'U', suffix: undefined });
  });

  it('dispatches the correct move for prime and double suffixes', () => {
    mountKeyboardInput();
    pressKey('j'); // U'
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'U', suffix: "'" });
    pressKey('m'); // U2
    expect(useCubeStore.getState().moveLog[1]!.move).toEqual({ base: 'U', suffix: '2' });
  });

  it('ignores unbound keys', () => {
    mountKeyboardInput();
    pressKey('1');
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('ignores OS key-repeat so a held key does not flood the move log', () => {
    mountKeyboardInput();
    pressKey('u', { repeat: true });
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('is suppressed while settingsStore.inputSuppressed is true', () => {
    mountKeyboardInput();
    useSettingsStore.getState().setInputSuppressed(true);
    pressKey('u');
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('is suppressed while a text input is focused', () => {
    mountKeyboardInput();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    pressKey('u');
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('resumes dispatching once the text input is blurred', () => {
    mountKeyboardInput();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    input.blur();
    pressKey('u');
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
  });

  it('reacts to a live rebind without remounting', () => {
    mountKeyboardInput();
    useKeybindStore.getState().rebind('U', '1');
    pressKey('1');
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'U', suffix: undefined });
  });

  it('a scrambled cube can be solved via keyboard-dispatched inverse moves', () => {
    mountKeyboardInput();
    useCubeStore.getState().scramble(42, 5);
    const scrambleMoves = useCubeStore.getState().moveLog.map((e) => e.move);
    for (const move of [...scrambleMoves].reverse()) {
      const inverseKey =
        move.suffix === "'"
          ? { base: move.base, suffix: undefined }
          : move.suffix === '2'
            ? { base: move.base, suffix: '2' as const }
            : { base: move.base, suffix: "'" as const };
      const id = inverseKey.base + (inverseKey.suffix ?? '');
      const key = useKeybindStore.getState().bindings[id];
      pressKey(key!);
    }
    expect(isSolved(useCubeStore.getState().cubeState)).toBe(true);
  });

  it('input-to-logical-state latency stays under one frame (ROADMAP.md Phase 3: <=16ms)', () => {
    mountKeyboardInput();
    const start = performance.now();
    pressKey('u');
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(16);
  });
});

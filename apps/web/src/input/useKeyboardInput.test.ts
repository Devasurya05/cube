import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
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

// RTL cleanup between tests is registered globally in vitest.setup.ts —
// it unmounts renderHook results too, so each test's
// `window.addEventListener('keydown', ...)` doesn't leak into the next.
function mountKeyboardInput(): void {
  renderHook(() => useKeyboardInput());
}

beforeEach(() => {
  useCubeStore.getState().reset();
  useKeybindStore.getState().resetToDefault();
  useSettingsStore.getState().setInputSuppressed(false);
  document.body.innerHTML = '';
});

describe('useKeyboardInput', () => {
  it('dispatches the bound move for a plain keydown', () => {
    mountKeyboardInput();
    pressKey('f');
    expect(isSolved(useCubeStore.getState().cubeState)).toBe(false);
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'U', suffix: undefined });
  });

  it('dispatches the correct move for prime and double suffixes', () => {
    mountKeyboardInput();
    pressKey('r'); // U'
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'U', suffix: "'" });
    pressKey('v'); // U2
    expect(useCubeStore.getState().moveLog[1]!.move).toEqual({ base: 'U', suffix: '2' });
  });

  it('ignores unbound keys', () => {
    mountKeyboardInput();
    pressKey('4'); // '4' is deliberately unused by DEFAULT_KEY_BINDINGS (S/E use 1/2/3/8/9/0)
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('ignores OS key-repeat so a held key does not flood the move log', () => {
    mountKeyboardInput();
    pressKey('f', { repeat: true });
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('is suppressed while settingsStore.inputSuppressed is true', () => {
    mountKeyboardInput();
    useSettingsStore.getState().setInputSuppressed(true);
    pressKey('f');
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('is suppressed while a text input is focused', () => {
    mountKeyboardInput();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    pressKey('f');
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('resumes dispatching once the text input is blurred', () => {
    mountKeyboardInput();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    input.blur();
    pressKey('f');
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
  });

  it('reacts to a live rebind without remounting', () => {
    mountKeyboardInput();
    useKeybindStore.getState().rebind('U', '4');
    pressKey('4');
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
    pressKey('f');
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(16);
  });
});

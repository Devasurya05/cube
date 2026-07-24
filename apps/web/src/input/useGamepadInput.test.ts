import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { useGamepadInput } from './useGamepadInput';

interface FakeButton {
  readonly pressed: boolean;
}
interface FakeGamepad {
  readonly index: number;
  readonly buttons: readonly FakeButton[];
}

function makeGamepad(index: number, pressedIndices: readonly number[] = []): FakeGamepad {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressedIndices.includes(i) }));
  return { index, buttons };
}

let pads: readonly (FakeGamepad | null)[] = [];
let rafCallback: FrameRequestCallback | null = null;
let rafHandle = 0;

function tick(): void {
  const cb = rafCallback;
  rafCallback = null;
  cb?.(0);
}

// RTL cleanup between tests (registered globally in vitest.setup.ts)
// unmounts this renderHook result too, so no manual unmount tracking is
// needed here beyond the gamepad-specific stubs cleaned up below.
function mount(): void {
  renderHook(() => useGamepadInput());
}

beforeEach(() => {
  pads = [];
  rafCallback = null;
  rafHandle = 0;
  useCubeStore.getState().reset();
  useSettingsStore.getState().setInputSuppressed(false);

  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafCallback = cb;
    return ++rafHandle;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    rafCallback = null;
  });

  Object.defineProperty(navigator, 'getGamepads', {
    value: () => pads,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'getGamepads');
});

describe('useGamepadInput', () => {
  it('does not poll when no gamepad is connected (no overhead beyond the one connection check)', () => {
    mount();
    expect(rafCallback).toBeNull();
  });

  it('starts polling when a gamepad is already connected at mount time', () => {
    pads = [makeGamepad(0)];
    mount();
    expect(rafCallback).not.toBeNull();
  });

  it('starts polling on a gamepadconnected event', () => {
    mount();
    expect(rafCallback).toBeNull();
    pads = [makeGamepad(0)];
    window.dispatchEvent(new Event('gamepadconnected'));
    expect(rafCallback).not.toBeNull();
  });

  it('dispatches the bound move once when a button transitions to pressed', () => {
    pads = [makeGamepad(0, [4])]; // left bumper -> L
    mount();
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'L', suffix: undefined });
  });

  it('does not re-dispatch while the button stays held across polled frames', () => {
    pads = [makeGamepad(0, [4])];
    mount();
    tick();
    pads = [makeGamepad(0, [4])];
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
  });

  it('dispatches again after a release and a fresh press', () => {
    pads = [makeGamepad(0, [4])];
    mount();
    tick();
    pads = [makeGamepad(0, [])];
    tick();
    pads = [makeGamepad(0, [4])];
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(2);
  });

  it('ignores buttons with no default binding', () => {
    pads = [makeGamepad(0, [16])]; // home button, unbound
    mount();
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('is suppressed while settingsStore.inputSuppressed is true', () => {
    pads = [makeGamepad(0, [4])];
    mount();
    useSettingsStore.getState().setInputSuppressed(true);
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('stops polling once the last gamepad disconnects', () => {
    pads = [makeGamepad(0)];
    mount();
    expect(rafCallback).not.toBeNull();
    pads = [];
    window.dispatchEvent(new Event('gamepaddisconnected'));
    expect(rafCallback).toBeNull();
  });

  it('does nothing and throws no errors when the Gamepad API is unavailable', () => {
    Reflect.deleteProperty(navigator, 'getGamepads');
    expect(() => mount()).not.toThrow();
    expect(rafCallback).toBeNull();
  });
});

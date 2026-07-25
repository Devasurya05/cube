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

  it('dispatches plain slice moves M, E, and S from their default buttons when the modifier is not held (docs/DECISIONS.md D-019)', () => {
    pads = [makeGamepad(0, [9])]; // start -> M
    mount();
    tick();
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'M', suffix: undefined });

    pads = [makeGamepad(0, [10])]; // left stick click -> E
    tick();
    expect(useCubeStore.getState().moveLog[1]!.move).toEqual({ base: 'E', suffix: undefined });

    pads = [makeGamepad(0, [11])]; // right stick click -> S
    tick();
    expect(useCubeStore.getState().moveLog[2]!.move).toEqual({ base: 'S', suffix: undefined });
  });

  it("dispatches M', E', and S' when their button is pressed while the modifier (button 8) is held", () => {
    pads = [makeGamepad(0, [8, 9])]; // modifier + start -> M'
    mount();
    tick();
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'M', suffix: "'" });

    pads = [makeGamepad(0, [8, 10])]; // modifier + left stick click -> E'
    tick();
    expect(useCubeStore.getState().moveLog[1]!.move).toEqual({ base: 'E', suffix: "'" });

    pads = [makeGamepad(0, [8, 11])]; // modifier + right stick click -> S'
    tick();
    expect(useCubeStore.getState().moveLog[2]!.move).toEqual({ base: 'S', suffix: "'" });
  });

  it('the modifier button never dispatches a move by itself, pressed alone or released alone', () => {
    pads = [makeGamepad(0, [8])]; // modifier alone
    mount();
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
    pads = [makeGamepad(0, [])]; // release
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(0);
  });

  it('holding the modifier does not change a button with no modified variant (e.g. L stays L)', () => {
    pads = [makeGamepad(0, [8, 4])]; // modifier + left bumper (L, no modified form)
    mount();
    tick();
    expect(useCubeStore.getState().moveLog[0]!.move).toEqual({ base: 'L', suffix: undefined });
  });

  it('pressing the modifier after a button is already held does not retroactively re-dispatch it as modified', () => {
    pads = [makeGamepad(0, [9])]; // start pressed first, unmodified -> M
    mount();
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(1);
    pads = [makeGamepad(0, [8, 9])]; // modifier now also held, start still held (not a fresh press)
    tick();
    expect(useCubeStore.getState().moveLog).toHaveLength(1); // no re-dispatch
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

import { renderHook } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetDbForTests } from '../persistence/db';
import { useSessionStore } from '../sessions/sessionStore';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { _resetTimerModuleStateForTests, useTimerStore } from './timerStore';
import { useTimerKeys } from './useTimerKeys';

function keyDown(key: string, opts: Partial<KeyboardEventInit> = {}): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opts }),
  );
}
function keyUp(key: string): void {
  window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
}

function mount(): void {
  renderHook(() => useTimerKeys());
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
  localStorage.clear();
  document.body.innerHTML = '';

  useCubeStore.getState().reset();
  useSettingsStore.setState({ inputSuppressed: false, inspectionEnabled: true });
  useSessionStore.setState({
    sessions: [],
    currentSessionId: 'test-session',
    results: [],
    ready: true,
  });
  _resetTimerModuleStateForTests();
  useTimerStore.setState({ phase: 'idle', scrambleAlg: null, lastResult: null });

  vi.useFakeTimers();
});

describe('useTimerKeys arming', () => {
  it('Space keydown from idle begins inspecting', () => {
    mount();
    keyDown(' ');
    expect(useTimerStore.getState().phase).toBe('inspecting');
  });

  it('holding Space for 300ms arms the timer', () => {
    mount();
    keyDown(' ');
    vi.advanceTimersByTime(300);
    expect(useTimerStore.getState().phase).toBe('armed');
  });

  it('releasing before 300ms cancels the arm and stays inspecting', () => {
    mount();
    keyDown(' ');
    vi.advanceTimersByTime(100);
    keyUp(' ');
    expect(useTimerStore.getState().phase).toBe('inspecting');
    vi.advanceTimersByTime(300); // the cleared timeout must not still fire
    expect(useTimerStore.getState().phase).toBe('inspecting');
  });

  it('releasing after 300ms starts the timer', () => {
    mount();
    keyDown(' ');
    vi.advanceTimersByTime(300);
    keyUp(' ');
    expect(useTimerStore.getState().phase).toBe('running');
  });

  it('ignores OS key-repeat on the arm key', () => {
    mount();
    keyDown(' ');
    keyDown(' ', { repeat: true });
    vi.advanceTimersByTime(300);
    keyDown(' ', { repeat: true });
    expect(useTimerStore.getState().phase).toBe('armed');
  });

  it('is suppressed while a text input is focused', () => {
    mount();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    keyDown(' ');
    expect(useTimerStore.getState().phase).toBe('idle');
  });
});

describe('useTimerKeys stopping', () => {
  function reachRunning(): void {
    keyDown(' ');
    vi.advanceTimersByTime(300);
    keyUp(' ');
  }

  it('Space stops while running', () => {
    mount();
    reachRunning();
    keyDown(' ');
    expect(useTimerStore.getState().phase).toBe('stopped');
  });

  it('Enter stops while running', () => {
    mount();
    reachRunning();
    keyDown('Enter');
    expect(useTimerStore.getState().phase).toBe('stopped');
  });

  it('Escape stops while running', () => {
    mount();
    reachRunning();
    keyDown('Escape');
    expect(useTimerStore.getState().phase).toBe('stopped');
  });

  it('a cube move key does not stop the timer while running', () => {
    mount();
    reachRunning();
    keyDown('r');
    expect(useTimerStore.getState().phase).toBe('running');
  });

  it('ignores OS key-repeat on stop keys', () => {
    mount();
    reachRunning();
    keyDown('Enter', { repeat: true });
    expect(useTimerStore.getState().phase).toBe('running');
  });
});

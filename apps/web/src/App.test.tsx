import { render, screen } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { _resetDbForTests } from './persistence/db';
import { useSessionStore } from './sessions/sessionStore';
import { _resetTimerModuleStateForTests, useTimerStore } from './timer/timerStore';

// jsdom has no real WebGL context, so the actual <Canvas> (R3F) can't mount
// here — that's exercised via @react-three/test-renderer instead
// (src/scene/sceneAssertion.test.tsx). This test only verifies composition.
// vi.mock calls are hoisted above imports by Vitest's transform.
vi.mock('./scene/CubeScene', () => ({
  CubeScene: () => <div data-testid="cube-scene-stub" />,
}));

beforeEach(() => {
  // App.tsx's mount effect calls recoverAbortedAttempts() then
  // sessionStore.initialize(), both of which touch IndexedDB for real.
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
  localStorage.clear();
  useSessionStore.setState({
    sessions: [],
    currentSessionId: crypto.randomUUID(),
    results: [],
    ready: false,
  });
  _resetTimerModuleStateForTests();
  useTimerStore.setState({ phase: 'idle', scrambleAlg: null, lastResult: null });
});

describe('App', () => {
  it('renders the cube scene, timer, session panel, and settings panel', () => {
    render(<App />);
    expect(screen.getByTestId('cube-scene-stub')).toBeInTheDocument();
    expect(screen.getByLabelText(/cube settings/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/session and stats/i)).toBeInTheDocument();
    // Timer.tsx has no single labelled landmark; its idle hint text is a
    // stable, always-present signal that it mounted and rendered.
    expect(screen.getByText(/hold space to scramble/i)).toBeInTheDocument();
  });
});

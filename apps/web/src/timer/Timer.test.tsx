import { act, render, screen, waitFor } from '@testing-library/react';
import { invertAlg, parseAlg } from 'cube-engine';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetDbForTests } from '../persistence/db';
import { useSessionStore } from '../sessions/sessionStore';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { Timer } from './Timer';
import { _resetTimerModuleStateForTests, useTimerStore } from './timerStore';

let clock = 0;
function setClock(ms: number): void {
  clock = ms;
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
  localStorage.clear();

  clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(Date, 'now').mockImplementation(() => clock);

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
});

// Every direct store mutation below is wrapped in act() — these tests call
// timerStore actions straight from test code (not through fireEvent, which
// wraps automatically), and this project's vitest.setup.ts sets
// IS_REACT_ACT_ENVIRONMENT=true globally (for @react-three/test-renderer),
// so React expects every update to be act()-wrapped to flush synchronously.
function armAndRelease(inspectionElapsedMs: number): void {
  act(() => useTimerStore.getState().beginHold());
  setClock(clock + 300);
  act(() => useTimerStore.getState().holdThresholdReached());
  setClock(clock + Math.max(0, inspectionElapsedMs - 300));
  act(() => useTimerStore.getState().releaseHold());
}

describe('Timer', () => {
  it('idle shows the static placeholder and the hold-to-start hint', () => {
    render(<Timer />);
    expect(screen.getByText('0.00')).toBeInTheDocument();
    expect(screen.getByText(/hold space to scramble/i)).toBeInTheDocument();
  });

  it('inspecting shows the scramble and a countdown, updated live via requestAnimationFrame', async () => {
    render(<Timer />);
    act(() => useTimerStore.getState().beginHold());
    expect(screen.getByText(useTimerStore.getState().scrambleAlg!)).toBeInTheDocument();
    expect(screen.getByText('15')).toBeInTheDocument();

    setClock(clock + 3_000);
    await waitFor(() => expect(screen.getByText('12')).toBeInTheDocument());
  });

  it('armed shows the release cue', () => {
    render(<Timer />);
    act(() => useTimerStore.getState().beginHold());
    setClock(clock + 300);
    act(() => useTimerStore.getState().holdThresholdReached());
    expect(screen.getByText(/release to start/i)).toBeInTheDocument();
  });

  it('armed shows "Inspection overrun" once the 17s window passes, live, without re-arming', async () => {
    render(<Timer />);
    act(() => useTimerStore.getState().beginHold());
    setClock(clock + 300);
    act(() => useTimerStore.getState().holdThresholdReached());
    expect(screen.queryByText(/inspection overrun/i)).not.toBeInTheDocument();

    setClock(clock + 17_001);
    await waitFor(() => expect(screen.getByText(/inspection overrun/i)).toBeInTheDocument());
  });

  it('running ticks the elapsed stopwatch live', async () => {
    render(<Timer />);
    armAndRelease(1_000);
    expect(screen.getByText(/press space, enter, or escape/i)).toBeInTheDocument();

    setClock(clock + 5_000);
    await waitFor(() => expect(screen.getByText('5.00')).toBeInTheDocument());
  });

  it('stopped shows the OK result and announces it', async () => {
    render(<Timer />);
    armAndRelease(1_000);
    const scrambleAlg = useTimerStore.getState().scrambleAlg!;
    act(() => useCubeStore.getState().dispatchAlg(invertAlg(parseAlg(scrambleAlg))));
    setClock(clock + 5_000);
    act(() => useTimerStore.getState().stopTimer());

    expect(screen.getByText('5.00')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Solve complete: 5.00 seconds.');
  });

  it('stopped with a +2 penalty shows the raw time alongside the adjusted result', () => {
    render(<Timer />);
    armAndRelease(16_000); // 15-17s inspection overrun -> +2
    const scrambleAlg = useTimerStore.getState().scrambleAlg!;
    act(() => useCubeStore.getState().dispatchAlg(invertAlg(parseAlg(scrambleAlg))));
    setClock(clock + 5_000);
    act(() => useTimerStore.getState().stopTimer());

    expect(useTimerStore.getState().lastResult).toEqual({
      timeMs: 5_000,
      penalty: '+2',
      resultMs: 7_000,
    });
    expect(screen.getByText('7.00')).toBeInTheDocument();
    expect(screen.getByText('+2 (5.00 raw)')).toBeInTheDocument();
  });

  it('stopped shows DNF when the cube was not solved', () => {
    render(<Timer />);
    armAndRelease(1_000);
    setClock(clock + 3_000);
    act(() => useTimerStore.getState().stopTimer());
    expect(screen.getByText('DNF')).toBeInTheDocument();
  });
});

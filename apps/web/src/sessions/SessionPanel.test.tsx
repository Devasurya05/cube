import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { _resetDbForTests, type StoredAttempt } from '../persistence/db';
import { _resetTimerModuleStateForTests, useTimerStore } from '../timer/timerStore';
import { SessionPanel } from './SessionPanel';
import { useSessionStore } from './sessionStore';

beforeEach(() => {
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

function attempt(overrides: Partial<StoredAttempt> = {}): StoredAttempt {
  return {
    id: crypto.randomUUID(),
    sessionId: useSessionStore.getState().currentSessionId,
    events: [],
    createdAt: Date.now(),
    status: 'completed',
    timeMs: 10_000,
    penalty: 'OK',
    resultMs: 10_000,
    ...overrides,
  };
}

describe('SessionPanel', () => {
  it('shows a loading state before the session store is ready', () => {
    render(<SessionPanel />);
    expect(screen.getByText(/loading sessions/i)).toBeInTheDocument();
  });

  it('shows the bootstrapped default session and empty stats once ready', async () => {
    render(<SessionPanel />);
    await act(() => useSessionStore.getState().initialize());
    expect(screen.getByRole('combobox', { name: 'Session' })).toHaveValue(
      useSessionStore.getState().currentSessionId,
    );
    expect(screen.getAllByText('–').length).toBeGreaterThan(0); // no results yet
  });

  it('computes and displays live stats from session results', async () => {
    render(<SessionPanel />);
    await act(() => useSessionStore.getState().initialize());
    const sessionId = useSessionStore.getState().currentSessionId;
    act(() => {
      useSessionStore
        .getState()
        .recordResult(attempt({ sessionId, timeMs: 12_340, resultMs: 12_340 }));
    });
    const singleRow = screen.getByText('Single').closest('div')!;
    expect(within(singleRow).getByText('12.34')).toBeInTheDocument();
  });

  it('lists recent results, marking aborted attempts distinctly', async () => {
    render(<SessionPanel />);
    await act(() => useSessionStore.getState().initialize());
    const sessionId = useSessionStore.getState().currentSessionId;
    act(() => {
      useSessionStore
        .getState()
        .recordResult(attempt({ sessionId, penalty: 'DNF', timeMs: 5_000, resultMs: null }));
      useSessionStore
        .getState()
        .recordResult(attempt({ sessionId, status: 'aborted', timeMs: null, resultMs: null }));
    });
    const items = screen.getByLabelText('Recent results').querySelectorAll('li');
    // Rendered most-recent-first: aborted, then DNF.
    expect(items[0]!.textContent).toBe('Aborted');
    expect(items[1]!.textContent).toBe('DNF');
  });

  it('creating a new session switches to it and clears history for the new one', async () => {
    render(<SessionPanel />);
    await act(() => useSessionStore.getState().initialize());

    fireEvent.change(screen.getByPlaceholderText('New session name'), {
      target: { value: 'Warmup' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'New session' }));

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Session' })).toHaveDisplayValue('Warmup'),
    );
  });

  it('disables session controls while a timed attempt is in progress', async () => {
    render(<SessionPanel />);
    await act(() => useSessionStore.getState().initialize());
    act(() => useTimerStore.setState({ phase: 'running' }));
    expect(screen.getByRole('combobox', { name: 'Session' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'New session' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Archive session' })).toBeDisabled();
  });

  it('the archive button is disabled when only one active session exists', async () => {
    render(<SessionPanel />);
    await act(() => useSessionStore.getState().initialize());
    expect(screen.getByRole('button', { name: 'Archive session' })).toBeDisabled();
  });
});

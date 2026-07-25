import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSolvedState, isSolved } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { useKeybindStore } from '../input/keybindStore';
import { useSettingsStore } from '../store/settingsStore';
import { useTimerStore } from '../timer/timerStore';
import { defaultTheme } from '../theme/themes';
import { ThemeProvider } from '../theme/ThemeContext';
import { SettingsPanel } from './SettingsPanel';

function renderPanel() {
  return render(
    <ThemeProvider>
      <SettingsPanel />
    </ThemeProvider>,
  );
}

// RTL cleanup between tests is registered globally in vitest.setup.ts.

beforeEach(() => {
  useCubeStore.getState().reset();
  useSettingsStore.setState({
    reducedMotionOverride: false,
    systemReducedMotion: false,
    inspectionEnabled: true,
    storageWasReset: false,
  });
  localStorage.clear();
  useKeybindStore.getState().resetToDefault();
  useKeybindStore.setState({ storageWasReset: false });
  useTimerStore.setState({ phase: 'idle', scrambleAlg: null, lastResult: null });
});

describe('SettingsPanel', () => {
  it('Scramble dispatches a non-trivial algorithm', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Scramble' }));
    expect(useCubeStore.getState().moveLog.length).toBeGreaterThan(0);
    expect(isSolved(useCubeStore.getState().cubeState)).toBe(false);
  });

  it('Reset returns the cube to solved with an empty move log', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Scramble' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(useCubeStore.getState().cubeState).toEqual(createSolvedState());
    expect(useCubeStore.getState().moveLog).toEqual([]);
  });

  it('toggles reduced motion', () => {
    renderPanel();
    const checkbox = screen.getByRole('checkbox', { name: /reduced motion/i });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(true);
  });

  it('toggles 15s inspection', () => {
    renderPanel();
    const checkbox = screen.getByRole('checkbox', { name: /15s inspection/i });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    expect(useSettingsStore.getState().inspectionEnabled).toBe(false);
  });

  it('switches theme via the select', () => {
    renderPanel();
    const select = screen.getByRole('combobox', { name: /theme/i });
    expect(select).toHaveValue(defaultTheme.id);
    fireEvent.change(select, { target: { value: 'high-contrast' } });
    expect(select).toHaveValue('high-contrast');
  });

  it('the keybind editor is collapsed by default and expands on toggle', () => {
    renderPanel();
    expect(screen.queryByText('Keybinds', { selector: 'h3' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /keybinds/i }));
    expect(screen.getByText('Keybinds', { selector: 'h3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /keybinds/i }));
    expect(screen.queryByText('Keybinds', { selector: 'h3' })).not.toBeInTheDocument();
  });

  it('the controls reference is collapsed by default and expands on toggle', () => {
    renderPanel();
    expect(screen.queryByLabelText('Controls reference')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /controls/i }));
    expect(screen.getByLabelText('Controls reference')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /controls/i }));
    expect(screen.queryByLabelText('Controls reference')).not.toBeInTheDocument();
  });

  it('shows no storage notice by default', () => {
    renderPanel();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows a dismissible notice when saved keybinds failed to load, and hides it once dismissed', () => {
    useKeybindStore.setState({ storageWasReset: true });
    renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(/couldn.t be loaded/i);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(useKeybindStore.getState().storageWasReset).toBe(false);
  });

  it('shows a dismissible notice when saved preferences failed to load, and hides it once dismissed', () => {
    useSettingsStore.setState({ storageWasReset: true });
    renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(/preferences couldn.t be loaded/i);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(useSettingsStore.getState().storageWasReset).toBe(false);
  });

  it('disables Scramble and Reset while a timed attempt is in progress', () => {
    useTimerStore.setState({ phase: 'running' });
    renderPanel();
    expect(screen.getByRole('button', { name: 'Scramble' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('re-enables Scramble and Reset once the attempt is idle again', () => {
    renderPanel();
    expect(screen.getByRole('button', { name: 'Scramble' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
  });
});

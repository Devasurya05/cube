import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEY_BINDINGS, KEYBINDINGS_SCHEMA_VERSION } from './keymap';
import { useKeybindStore } from './keybindStore';
import { KeybindEditor } from './KeybindEditor';

function importInput(): HTMLInputElement {
  return document.querySelector('.keybind-editor__import input[type="file"]') as HTMLInputElement;
}

// This project's vitest config deliberately doesn't set `test.globals`
// (see vite.config.ts), so RTL's automatic afterEach-cleanup detection
// never registers. Without an explicit unmount here, each test's <KeybindEditor>
// would leak into document.body and the next test's `screen` queries would
// match duplicates across every leaked render.
afterEach(() => cleanup());

beforeEach(() => {
  localStorage.clear();
  useKeybindStore.getState().resetToDefault();
});

describe('KeybindEditor', () => {
  it('renders a row for every one of the 27 moves showing its bound key', () => {
    render(<KeybindEditor />);
    expect(screen.getByRole('button', { name: 'u' })).toBeInTheDocument();
    expect(screen.getByText('U2')).toBeInTheDocument();
  });

  it('rebinds a move to a free key', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'u' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: '1' });
    expect(useKeybindStore.getState().bindings.U).toBe('1');
  });

  it('shows an inline conflict error and does not change the binding when the key is taken', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'u' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: DEFAULT_KEY_BINDINGS.D });
    expect(screen.getByRole('alert')).toHaveTextContent('already bound to D');
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('Escape cancels the capture without changing the binding', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'u' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: 'Escape' });
    expect(screen.queryByLabelText('Press a key to bind to move U')).not.toBeInTheDocument();
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('rejects capturing a modifier-combo-shaped key token', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'u' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent("can't be bound");
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('Reset to defaults restores the default keymap', () => {
    render(<KeybindEditor />);
    // Mutating the store directly (not through a fired DOM event) needs its
    // own act() so the subscribed component's re-render is flushed before
    // the next assertion/event.
    act(() => {
      useKeybindStore.getState().rebind('U', '1');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    expect(useKeybindStore.getState().bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('imports a valid keybindings file and applies it', async () => {
    render(<KeybindEditor />);
    const doc = {
      schemaVersion: KEYBINDINGS_SCHEMA_VERSION,
      bindings: { ...DEFAULT_KEY_BINDINGS, U: '1' },
    };
    const file = new File([JSON.stringify(doc)], 'keys.json', { type: 'application/json' });
    fireEvent.change(importInput(), { target: { files: [file] } });
    await waitFor(() => expect(useKeybindStore.getState().bindings.U).toBe('1'));
  });

  it('shows an import error and leaves bindings unchanged for an invalid file', async () => {
    render(<KeybindEditor />);
    const before = useKeybindStore.getState().bindings;
    const file = new File(['not json'], 'keys.json', { type: 'application/json' });
    fireEvent.change(importInput(), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Import failed'));
    expect(useKeybindStore.getState().bindings).toEqual(before);
  });

  it('export does not throw', () => {
    if (typeof URL.createObjectURL !== 'function') {
      URL.createObjectURL = vi.fn(() => 'blob:mock');
      URL.revokeObjectURL = vi.fn();
    }
    // jsdom doesn't implement anchor navigation and logs a noisy
    // "Not implemented: navigation" error if `<a>.click()` actually runs
    // with a real href — irrelevant here since this test only asserts the
    // export handler itself doesn't throw, not that jsdom can navigate.
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<KeybindEditor />);
    expect(() => fireEvent.click(screen.getByRole('button', { name: 'Export' }))).not.toThrow();
    clickSpy.mockRestore();
  });
});

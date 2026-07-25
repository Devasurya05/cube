import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEY_BINDINGS, KEYBINDINGS_SCHEMA_VERSION } from './keymap';
import { useKeybindStore } from './keybindStore';
import { KeybindEditor } from './KeybindEditor';

function importInput(): HTMLInputElement {
  return document.querySelector('.keybind-editor__import input[type="file"]') as HTMLInputElement;
}

// RTL cleanup between tests is registered globally in vitest.setup.ts.

beforeEach(() => {
  localStorage.clear();
  useKeybindStore.getState().resetToDefault();
});

describe('KeybindEditor', () => {
  it('renders a row for every one of the 36 moves showing its bound key', () => {
    render(<KeybindEditor />);
    expect(
      screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }),
    ).toBeInTheDocument();
    expect(screen.getByText('U2')).toBeInTheDocument();
  });

  it('groups moves under Face turns / Slice moves / Cube rotations headings, in that order', () => {
    render(<KeybindEditor />);
    const headings = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(headings).toEqual(['Face turns', 'Slice moves', 'Cube rotations']);

    // M (a slice move) appears after its heading, not under "Face turns".
    const sliceHeading = screen.getByText('Slice moves');
    const mRow = screen.getByRole('button', { name: /Rebind move M,/ }).closest('li')!;
    expect(
      sliceHeading.compareDocumentPosition(mRow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('gives every rebind button an accessible name naming both the move and its current key', () => {
    render(<KeybindEditor />);
    // A screen reader must be able to distinguish all 36 buttons from each
    // other — the bare key label alone ("f", "j", "v", ...) doesn't say
    // which move it controls.
    expect(
      screen.getByRole('button', { name: "Rebind move U', currently bound to r" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Rebind move U2, currently bound to v' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Rebind move R, currently bound to j' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Rebind move F2, currently bound to n' }),
    ).toBeInTheDocument();
  });

  it("updates a rebind button's accessible name after a successful rebind", () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: '4' });
    expect(
      screen.getByRole('button', { name: 'Rebind move U, currently bound to 4' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Rebind move U, currently bound to f' }),
    ).not.toBeInTheDocument();
  });

  it('rebinds a move to a free key', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: '4' });
    expect(useKeybindStore.getState().bindings.U).toBe('4');
  });

  it('shows a rebound arrow key as its glyph, not the raw event.key string', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    fireEvent.keyDown(screen.getByLabelText('Press a key to bind to move U'), { key: 'ArrowUp' });
    expect(useKeybindStore.getState().bindings.U).toBe('ArrowUp'); // stored value is the real key
    expect(
      screen.getByRole('button', { name: 'Rebind move U, currently bound to ↑' }),
    ).toBeInTheDocument();
  });

  it('shows an inline conflict error and does not change the binding when the key is taken', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: DEFAULT_KEY_BINDINGS.D });
    expect(screen.getByRole('alert')).toHaveTextContent('already bound to D');
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('Escape cancels the capture without changing the binding', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: 'Escape' });
    expect(screen.queryByLabelText('Press a key to bind to move U')).not.toBeInTheDocument();
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('rejects capturing a modifier-combo-shaped key token', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent("can't be bound");
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('rejects capturing the space bar, naming it as reserved for the timer', () => {
    render(<KeybindEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Rebind move U, currently bound to f' }));
    const capture = screen.getByLabelText('Press a key to bind to move U');
    fireEvent.keyDown(capture, { key: ' ' });
    expect(screen.getByRole('alert')).toHaveTextContent(/reserved for the timer/i);
    expect(useKeybindStore.getState().bindings.U).toBe(DEFAULT_KEY_BINDINGS.U);
  });

  it('Reset to defaults restores the default keymap', () => {
    render(<KeybindEditor />);
    // Mutating the store directly (not through a fired DOM event) needs its
    // own act() so the subscribed component's re-render is flushed before
    // the next assertion/event.
    act(() => {
      useKeybindStore.getState().rebind('U', '4');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    expect(useKeybindStore.getState().bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('imports a valid keybindings file and applies it', async () => {
    render(<KeybindEditor />);
    const doc = {
      schemaVersion: KEYBINDINGS_SCHEMA_VERSION,
      bindings: { ...DEFAULT_KEY_BINDINGS, U: '4' },
    };
    const file = new File([JSON.stringify(doc)], 'keys.json', { type: 'application/json' });
    fireEvent.change(importInput(), { target: { files: [file] } });
    await waitFor(() => expect(useKeybindStore.getState().bindings.U).toBe('4'));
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

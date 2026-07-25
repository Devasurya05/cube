import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_KEY_BINDINGS, KEYBINDINGS_SCHEMA_VERSION } from './keymap';
import { findConflict, loadStoredBindings, moveIdForKey, useKeybindStore } from './keybindStore';

beforeEach(() => {
  localStorage.clear();
  useKeybindStore.getState().resetToDefault();
});

describe('findConflict', () => {
  it('returns null when the key is free', () => {
    expect(findConflict(DEFAULT_KEY_BINDINGS, 'U', '4')).toBeNull();
  });

  it('returns the owning moveId when the key is already bound to another move', () => {
    expect(findConflict(DEFAULT_KEY_BINDINGS, 'U', DEFAULT_KEY_BINDINGS.D!)).toBe('D');
  });

  it('does not conflict with the move being reassigned to its own current key', () => {
    expect(findConflict(DEFAULT_KEY_BINDINGS, 'U', DEFAULT_KEY_BINDINGS.U!)).toBeNull();
  });
});

describe('useKeybindStore', () => {
  it('starts from the default bindings', () => {
    expect(useKeybindStore.getState().bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('rebind succeeds for a free key and persists it', () => {
    // '4' is deliberately unused by DEFAULT_KEY_BINDINGS (the ergonomic
    // layout uses 1/2/3/8/9/0 for S/E, leaving 4-7 free).
    const result = useKeybindStore.getState().rebind('U', '4');
    expect(result).toEqual({ ok: true });
    expect(useKeybindStore.getState().bindings.U).toBe('4');

    const stored = JSON.parse(localStorage.getItem('cube.keybindings')!);
    expect(stored.schemaVersion).toBe(KEYBINDINGS_SCHEMA_VERSION);
    expect(stored.bindings.U).toBe('4');
  });

  it('rebind rejects a key already used by another move and leaves state unchanged', () => {
    const before = useKeybindStore.getState().bindings;
    const result = useKeybindStore.getState().rebind('U', DEFAULT_KEY_BINDINGS.D!);
    expect(result).toEqual({ ok: false, conflictWith: 'D' });
    expect(useKeybindStore.getState().bindings).toEqual(before);
  });

  it('rebind rejects an invalid key token (e.g. a modifier combo string)', () => {
    const result = useKeybindStore.getState().rebind('U', 'Shift+u');
    expect(result.ok).toBe(false);
  });

  it('resetToDefault restores the defaults after a rebind', () => {
    useKeybindStore.getState().rebind('U', '4');
    useKeybindStore.getState().resetToDefault();
    expect(useKeybindStore.getState().bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('export then import round-trips to an identical keymap', () => {
    useKeybindStore.getState().rebind('U', '4');
    const exported = useKeybindStore.getState().exportToJson();

    useKeybindStore.getState().resetToDefault();
    expect(useKeybindStore.getState().bindings.U).not.toBe('4');

    const result = useKeybindStore.getState().importFromJson(exported);
    expect(result).toEqual({ ok: true });
    expect(useKeybindStore.getState().bindings.U).toBe('4');
  });

  it('importFromJson rejects malformed JSON text and changes nothing', () => {
    const before = useKeybindStore.getState().bindings;
    const result = useKeybindStore.getState().importFromJson('{ not valid json');
    expect(result.ok).toBe(false);
    expect(useKeybindStore.getState().bindings).toEqual(before);
  });

  it('importFromJson rejects a document with a duplicate key binding and changes nothing', () => {
    const before = useKeybindStore.getState().bindings;
    const corrupt = {
      schemaVersion: KEYBINDINGS_SCHEMA_VERSION,
      bindings: { ...DEFAULT_KEY_BINDINGS, D: DEFAULT_KEY_BINDINGS.U },
    };
    const result = useKeybindStore.getState().importFromJson(JSON.stringify(corrupt));
    expect(result.ok).toBe(false);
    expect(useKeybindStore.getState().bindings).toEqual(before);
  });

  it('importFromJson rejects a document missing a move and changes nothing', () => {
    const before = useKeybindStore.getState().bindings;
    const rest = Object.fromEntries(
      Object.entries(DEFAULT_KEY_BINDINGS).filter(([id]) => id !== 'U'),
    );
    const corrupt = { schemaVersion: KEYBINDINGS_SCHEMA_VERSION, bindings: rest };
    const result = useKeybindStore.getState().importFromJson(JSON.stringify(corrupt));
    expect(result.ok).toBe(false);
    expect(useKeybindStore.getState().bindings).toEqual(before);
  });
});

describe('loadStoredBindings', () => {
  it('reports no reset for a first-ever visit with nothing saved', () => {
    localStorage.removeItem('cube.keybindings');
    const loaded = loadStoredBindings();
    expect(loaded.wasReset).toBe(false);
    expect(loaded.bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('reports no reset when valid saved bindings load successfully', () => {
    localStorage.setItem(
      'cube.keybindings',
      JSON.stringify({
        schemaVersion: KEYBINDINGS_SCHEMA_VERSION,
        bindings: { ...DEFAULT_KEY_BINDINGS, U: '4' },
      }),
    );
    const loaded = loadStoredBindings();
    expect(loaded.wasReset).toBe(false);
    expect(loaded.bindings.U).toBe('4');
  });

  it('reports a reset and falls back to defaults for malformed JSON text', () => {
    localStorage.setItem('cube.keybindings', '{ not valid json');
    const loaded = loadStoredBindings();
    expect(loaded.wasReset).toBe(true);
    expect(loaded.bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('reports a reset and falls back to defaults for schema-invalid content', () => {
    localStorage.setItem(
      'cube.keybindings',
      JSON.stringify({ schemaVersion: 999, bindings: { nonsense: true } }),
    );
    const loaded = loadStoredBindings();
    expect(loaded.wasReset).toBe(true);
    expect(loaded.bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });
});

describe('useKeybindStore storage notice', () => {
  it('dismissStorageNotice clears storageWasReset', () => {
    useKeybindStore.setState({ storageWasReset: true });
    expect(useKeybindStore.getState().storageWasReset).toBe(true);
    useKeybindStore.getState().dismissStorageNotice();
    expect(useKeybindStore.getState().storageWasReset).toBe(false);
  });
});

describe('moveIdForKey', () => {
  it('finds the move bound to a given key', () => {
    expect(moveIdForKey(DEFAULT_KEY_BINDINGS, 'f')).toBe('U');
  });

  it('returns undefined for an unbound key', () => {
    expect(moveIdForKey(DEFAULT_KEY_BINDINGS, '4')).toBeUndefined();
  });
});

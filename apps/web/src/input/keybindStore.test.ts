import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_KEY_BINDINGS, KEYBINDINGS_SCHEMA_VERSION } from './keymap';
import { findConflict, moveIdForKey, useKeybindStore } from './keybindStore';

beforeEach(() => {
  localStorage.clear();
  useKeybindStore.getState().resetToDefault();
});

describe('findConflict', () => {
  it('returns null when the key is free', () => {
    expect(findConflict(DEFAULT_KEY_BINDINGS, 'U', 'v')).toBeNull();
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
    const result = useKeybindStore.getState().rebind('U', '1');
    expect(result).toEqual({ ok: true });
    expect(useKeybindStore.getState().bindings.U).toBe('1');

    const stored = JSON.parse(localStorage.getItem('cube.keybindings')!);
    expect(stored.schemaVersion).toBe(KEYBINDINGS_SCHEMA_VERSION);
    expect(stored.bindings.U).toBe('1');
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
    useKeybindStore.getState().rebind('U', '1');
    useKeybindStore.getState().resetToDefault();
    expect(useKeybindStore.getState().bindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('export then import round-trips to an identical keymap', () => {
    useKeybindStore.getState().rebind('U', '1');
    const exported = useKeybindStore.getState().exportToJson();

    useKeybindStore.getState().resetToDefault();
    expect(useKeybindStore.getState().bindings.U).not.toBe('1');

    const result = useKeybindStore.getState().importFromJson(exported);
    expect(result).toEqual({ ok: true });
    expect(useKeybindStore.getState().bindings.U).toBe('1');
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

describe('moveIdForKey', () => {
  it('finds the move bound to a given key', () => {
    expect(moveIdForKey(DEFAULT_KEY_BINDINGS, 'u')).toBe('U');
  });

  it('returns undefined for an unbound key', () => {
    expect(moveIdForKey(DEFAULT_KEY_BINDINGS, '1')).toBeUndefined();
  });
});

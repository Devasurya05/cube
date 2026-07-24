import { create } from 'zustand';
import { ALL_MOVE_IDS, type MoveId } from './moveIds';
import {
  DEFAULT_KEY_BINDINGS,
  KEYBINDINGS_SCHEMA_VERSION,
  KeyBindingsSchema,
  isValidKeyToken,
  type KeyBindingsDoc,
} from './keymap';

const STORAGE_KEY = 'cube.keybindings';

function hasLocalStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

export interface LoadedBindings {
  readonly bindings: Record<MoveId, string>;
  /** True only when something was actually saved but couldn't be used (corrupted/incompatible) — not for a first-ever visit with nothing saved. */
  readonly wasReset: boolean;
}

/** Exported for direct testing — the live store is a singleton created once at module load, so corruption scenarios can't be exercised by reseeding localStorage after the fact. */
export function loadStoredBindings(): LoadedBindings {
  if (!hasLocalStorage()) return { bindings: { ...DEFAULT_KEY_BINDINGS }, wasReset: false };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return { bindings: { ...DEFAULT_KEY_BINDINGS }, wasReset: false };
  try {
    const parsed = KeyBindingsSchema.parse(JSON.parse(raw));
    return { bindings: { ...parsed.bindings }, wasReset: false };
  } catch {
    // Something was saved, but it didn't parse or validate (corrupted or
    // from an incompatible schema version): fall back to defaults rather
    // than crash, and let the caller surface a one-time notice — silently
    // reverting a user's customized keybinds with no explanation would be
    // a confusing, hard-to-diagnose surprise.
    return { bindings: { ...DEFAULT_KEY_BINDINGS }, wasReset: true };
  }
}

function persist(bindings: Record<MoveId, string>): void {
  if (!hasLocalStorage()) return;
  const doc: KeyBindingsDoc = { schemaVersion: KEYBINDINGS_SCHEMA_VERSION, bindings };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
}

/** The moveId already bound to `key`, if any, other than `exceptMoveId`. */
export function findConflict(
  bindings: Record<MoveId, string>,
  exceptMoveId: MoveId,
  key: string,
): MoveId | null {
  for (const id of ALL_MOVE_IDS) {
    if (id !== exceptMoveId && bindings[id] === key) return id;
  }
  return null;
}

export type RebindResult =
  { readonly ok: true } | { readonly ok: false; readonly conflictWith: MoveId };
export type ImportResult = { readonly ok: true } | { readonly ok: false; readonly error: string };

interface KeybindStoreState {
  readonly bindings: Record<MoveId, string>;
  /** True after loading saved keybinds failed and defaults were substituted — cleared by `dismissStorageNotice`. */
  readonly storageWasReset: boolean;
  rebind: (id: MoveId, key: string) => RebindResult;
  resetToDefault: () => void;
  importFromJson: (json: string) => ImportResult;
  exportToJson: () => string;
  dismissStorageNotice: () => void;
}

export const useKeybindStore = create<KeybindStoreState>((set, get) => {
  const loaded = loadStoredBindings();
  return {
    bindings: loaded.bindings,
    storageWasReset: loaded.wasReset,

    rebind: (id, key) => {
      if (!isValidKeyToken(key)) {
        return { ok: false, conflictWith: id };
      }
      const conflict = findConflict(get().bindings, id, key);
      if (conflict) return { ok: false, conflictWith: conflict };
      const next = { ...get().bindings, [id]: key };
      persist(next);
      set({ bindings: next });
      return { ok: true };
    },

    resetToDefault: () => {
      const next = { ...DEFAULT_KEY_BINDINGS };
      persist(next);
      set({ bindings: next });
    },

    importFromJson: (json) => {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(json);
      } catch {
        return { ok: false, error: 'Not valid JSON.' };
      }
      const result = KeyBindingsSchema.safeParse(parsedJson);
      if (!result.success) {
        return { ok: false, error: result.error.issues.map((i) => i.message).join('; ') };
      }
      const next = { ...result.data.bindings };
      persist(next);
      set({ bindings: next });
      return { ok: true };
    },

    exportToJson: () => {
      const doc: KeyBindingsDoc = {
        schemaVersion: KEYBINDINGS_SCHEMA_VERSION,
        bindings: get().bindings,
      };
      return JSON.stringify(doc, null, 2);
    },

    dismissStorageNotice: () => set({ storageWasReset: false }),
  };
});

/** Reverse lookup used by input dispatchers: which move (if any) is bound to `key`. */
export function moveIdForKey(bindings: Record<MoveId, string>, key: string): MoveId | undefined {
  return ALL_MOVE_IDS.find((id) => bindings[id] === key);
}

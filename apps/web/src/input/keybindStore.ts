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

function loadStoredBindings(): Record<MoveId, string> {
  if (!hasLocalStorage()) return { ...DEFAULT_KEY_BINDINGS };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return { ...DEFAULT_KEY_BINDINGS };
  try {
    const parsed = KeyBindingsSchema.parse(JSON.parse(raw));
    return { ...parsed.bindings };
  } catch {
    // Corrupted or outdated storage: fall back to defaults rather than crash.
    return { ...DEFAULT_KEY_BINDINGS };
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
  rebind: (id: MoveId, key: string) => RebindResult;
  resetToDefault: () => void;
  importFromJson: (json: string) => ImportResult;
  exportToJson: () => string;
}

export const useKeybindStore = create<KeybindStoreState>((set, get) => ({
  bindings: loadStoredBindings(),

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
}));

/** Reverse lookup used by input dispatchers: which move (if any) is bound to `key`. */
export function moveIdForKey(bindings: Record<MoveId, string>, key: string): MoveId | undefined {
  return ALL_MOVE_IDS.find((id) => bindings[id] === key);
}

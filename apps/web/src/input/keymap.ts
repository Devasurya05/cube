import { z } from 'zod';
import { ALL_MOVE_IDS, type MoveId } from './moveIds';

/**
 * Default keymap (ARCHITECTURE.md §7): each of the 9 move bases (U D L R F
 * B x y z) occupies one column of the keyboard; plain/prime/double read
 * top-to-bottom within that column (e.g. U/J/M, D/E/C). R and F sit in the
 * same physical column (R above F above V), so their prime/double keys are
 * substituted with the nearest free keys instead (documented in full in
 * apps/web/README.md). The result uses every letter A-Z except V, plus `.`
 * and `;` — all 27 keys unique, fully remappable via the keybind editor.
 */
export const DEFAULT_KEY_BINDINGS: Readonly<Record<MoveId, string>> = {
  U: 'u',
  "U'": 'j',
  U2: 'm',
  D: 'd',
  "D'": 'e',
  D2: 'c',
  L: 'l',
  "L'": 'o',
  L2: '.',
  R: 'r',
  "R'": 'i',
  R2: 'p',
  F: 'f',
  "F'": 'k',
  F2: ';',
  B: 'b',
  "B'": 'g',
  B2: 't',
  x: 'x',
  "x'": 's',
  x2: 'w',
  y: 'y',
  "y'": 'h',
  y2: 'n',
  z: 'z',
  "z'": 'a',
  z2: 'q',
};

const ARROW_KEYS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * A bindable key token is what ARCHITECTURE.md §7 allows — a single
 * printable character or one of the four arrow keys — minus the space bar,
 * which ARCHITECTURE.md §8 reserves as the timer's dedicated arm/release/
 * stop key (timer/useTimerKeys.ts hardcodes it independent of this store).
 * Binding a move to Space would make every keydown ambiguous between
 * "turn a face" and "arm/stop the timer"; excluding it here is what keeps
 * "move keys always just move" (the owner's Phase 4 decision) true for
 * every possible keymap, not only the shipped default.
 */
export function isValidKeyToken(key: string): boolean {
  if (key === ' ') return false;
  return ARROW_KEYS.has(key) || key.length === 1;
}

export const KEYBINDINGS_SCHEMA_VERSION = 1 as const;

const ALL_MOVE_ID_SET = new Set(ALL_MOVE_IDS);

export const KeyBindingsSchema = z
  .object({
    schemaVersion: z.literal(KEYBINDINGS_SCHEMA_VERSION),
    bindings: z.record(z.string(), z.string()),
  })
  .superRefine((doc, ctx) => {
    const ids = Object.keys(doc.bindings);

    for (const id of ALL_MOVE_IDS) {
      if (!(id in doc.bindings)) {
        ctx.addIssue({ code: 'custom', message: `missing binding for move "${id}"` });
      }
    }
    for (const id of ids) {
      if (!ALL_MOVE_ID_SET.has(id)) {
        ctx.addIssue({ code: 'custom', message: `unknown move id "${id}"` });
      }
    }

    const keyOwner = new Map<string, string>();
    for (const [id, key] of Object.entries(doc.bindings)) {
      if (!isValidKeyToken(key)) {
        ctx.addIssue({ code: 'custom', message: `invalid key "${key}" bound to "${id}"` });
        continue;
      }
      const existing = keyOwner.get(key);
      if (existing !== undefined) {
        ctx.addIssue({
          code: 'custom',
          message: `key "${key}" is bound to both "${existing}" and "${id}"`,
        });
      } else {
        keyOwner.set(key, id);
      }
    }
  });

export type KeyBindingsDoc = z.infer<typeof KeyBindingsSchema>;

export function defaultKeyBindingsDoc(): KeyBindingsDoc {
  return {
    schemaVersion: KEYBINDINGS_SCHEMA_VERSION,
    bindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

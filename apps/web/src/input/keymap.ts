import { z } from 'zod';
import { ALL_MOVE_IDS, type MoveId } from './moveIds';

/**
 * Default keymap (ARCHITECTURE.md §7) — a from-scratch ergonomic redesign
 * (Foundation Completion Pass, Session 12; supersedes the keymap-specific
 * parts of docs/DECISIONS.md D-019 — see the new decision entry logged
 * alongside this change, which is *not* a silent overwrite of D-019, only
 * of its keymap table). The previous layout gave each move base one QWERTY
 * column in roughly alphabetical order — it read cleanly on paper but had
 * no relationship to finger speed, hand grouping, or how often a move is
 * actually used. This layout is built from five explicit rules instead:
 *
 * 1. **Frequency -> finger strength.** Index fingers are fastest/most
 *    accurate; middle, then ring, then pinky are progressively slower to
 *    reach and return from blind. The 12 bases are ranked by roughly how
 *    often they occur in real solving (U, R highest; F, L next; D, B, y
 *    mid-tier; M, x lower; z, E, S lowest) and assigned to fingers in that
 *    order.
 * 2. **Frequency -> row, within a base's own plain/prime/double.** A
 *    base's plain form is used far more than its prime, which is used more
 *    than its double. So within each base's 3-key column, plain sits on
 *    the home row (zero travel from rest), prime on the top row, double on
 *    the bottom row — the rarest variant gets the row most typists find
 *    hardest to reach quickly. (The *old* layout put plain on the top row
 *    and prime on home — a real defect, since it asked for a reach on the
 *    single most common keystroke of all. This redesign corrects it.)
 * 3. **The two anchor keys go to the two most-used moves, split across
 *    hands.** F and J are the only two keys with a physical home-position
 *    bump on every keyboard — the fastest keys to find and return to
 *    blind. U (left hand, `f`) and R (right hand, `j`) are the two
 *    most-used moves by a wide margin, and they alternate constantly in
 *    cubing's single most common trigger ("sexy move", R U R' U'). Putting
 *    them on opposite hands means that trigger — `j f u r` — alternates
 *    hands on every keystroke, which is faster and less fatiguing than
 *    repeated same-hand presses (the same reason alternating-hand words
 *    are easier to touch-type than same-hand ones). This is a deliberate
 *    trade against letter-mnemonics: `u` is *not* bound to U (it's U', the
 *    top of R's column) and `r` is *not* bound to R (it's U', the top of
 *    U's column) — physical speed for the two most-used moves in the whole
 *    grammar was judged more valuable than the letter coincidence.
 * 4. **Related moves cluster by hand when they don't need to alternate.**
 *    L and U (both left hand) sit on adjacent home-row keys (`g`, `f`)
 *    because F2L insertions like L' U' L U are typically executed as one
 *    small same-hand motion, not a rapid cross-hand alternation —
 *    clustering minimizes travel instead. M (right hand) was deliberately
 *    *not* clustered with L (its "parent" face by rotation direction, the
 *    D-019 convention) specifically because M repeats against U in
 *    patterns like the H-perm (M2 U M2 U2 M2 U M2) — keeping M on the
 *    opposite hand from U makes that repeated pattern alternate hands too,
 *    which matters more in practice than a same-hand mnemonic for a slice
 *    move used far less than U.
 * 5. **Rarest moves get the least accessible keys.** z (rotation) and E/S
 *    (the two least-used slice moves) get the pinky and number-row
 *    positions — the layout spends its best real estate where it's used
 *    most, not evenly.
 *
 * This uses every letter A-Z (the old layout left out V), plus 4
 * punctuation keys and 6 digits (`1 2 3 8 9 0` — `4 5 6 7` are deliberately
 * left free for future use). Full per-cluster rationale and the letter
 * table are in apps/web/README.md.
 */
export const DEFAULT_KEY_BINDINGS: Readonly<Record<MoveId, string>> = {
  // Left hand, index-inner column (r/f/v) — U: the other half of the R/U
  // anchor-key pair (rule 3). f = home = U (plain); r = top = U' (prime);
  // v = bottom = U2 (double).
  U: 'f',
  "U'": 'r',
  U2: 'v',

  // Left hand, index-outer column (t/g/b) — L: clustered with U on the
  // same hand (rule 4), on the home-row key adjacent to f.
  L: 'g',
  "L'": 't',
  L2: 'b',

  // Left hand, middle-finger column (e/d/c) — B: mid-tier frequency, third
  // strongest left-hand finger.
  B: 'd',
  "B'": 'e',
  B2: 'c',

  // Left hand, ring-finger column (w/s/x) — y: the most-used whole-cube
  // rotation (AUF), grouped onto U's hand since it shares U's axis.
  y: 's',
  "y'": 'w',
  y2: 'x',

  // Left hand, pinky column (q/a/z) — z: the least-used rotation. z's
  // "parent" face (F) is right-handed, but the right hand's 5 columns were
  // already spoken for by higher-frequency moves, so z lands here as the
  // lowest-priority leftover (rule 5).
  z: 'a',
  "z'": 'q',
  z2: 'z',

  // Right hand, index-inner column (y/h/n) — F: high frequency
  // (OLL/F2L), the strongest available right-hand column once R claimed
  // index-outer.
  F: 'h',
  "F'": 'y',
  F2: 'n',

  // Right hand, index-outer column (u/j/m) — R: the other half of the R/U
  // anchor-key pair (rule 3). j = home = R (plain); u = top = R' (prime);
  // m = bottom = R2 (double).
  R: 'j',
  "R'": 'u',
  R2: 'm',

  // Right hand, middle-finger column (i/k/,) — D: mid-tier frequency.
  D: 'k',
  "D'": 'i',
  D2: ',',

  // Right hand, ring-finger column (o/l/.) — M: the most-used slice move,
  // deliberately kept on the opposite hand from U so repeated M/U patterns
  // (e.g. the H-perm) alternate hands (rule 4).
  M: 'l',
  "M'": 'o',
  M2: '.',

  // Right hand, pinky column (p/;//) — x: mid-low frequency. x's "parent"
  // face (R) is right-handed, so this is one of the two rotations that
  // *does* land on its parent's hand.
  x: ';',
  "x'": 'p',
  x2: '/',

  // Number row, left half — S: one of the two least-used moves in the
  // grammar; overflow position once all 10 letter-columns were spoken for
  // (rule 5).
  S: '1',
  "S'": '2',
  S2: '3',

  // Number row, right half — E: the other least-used move; placed near
  // the right hand for rough proximity to D, its "parent" face.
  E: '8',
  "E'": '9',
  E2: '0',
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

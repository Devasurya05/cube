import { describe, expect, it } from 'vitest';
import { ALL_MOVE_IDS } from './moveIds';
import {
  DEFAULT_KEY_BINDINGS,
  KeyBindingsSchema,
  defaultKeyBindingsDoc,
  isValidKeyToken,
} from './keymap';

describe('DEFAULT_KEY_BINDINGS', () => {
  it('binds every one of the 27 moves to a unique key', () => {
    const ids = Object.keys(DEFAULT_KEY_BINDINGS);
    expect(new Set(ids)).toEqual(new Set(ALL_MOVE_IDS));
    const keys = Object.values(DEFAULT_KEY_BINDINGS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('uses only valid key tokens', () => {
    for (const key of Object.values(DEFAULT_KEY_BINDINGS)) {
      expect(isValidKeyToken(key)).toBe(true);
    }
  });

  it('parses as a valid KeyBindingsDoc', () => {
    expect(() => KeyBindingsSchema.parse(defaultKeyBindingsDoc())).not.toThrow();
  });
});

describe('isValidKeyToken', () => {
  it('accepts single printable characters', () => {
    expect(isValidKeyToken('u')).toBe(true);
    expect(isValidKeyToken(';')).toBe(true);
  });

  it('accepts the four arrow keys', () => {
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      expect(isValidKeyToken(k)).toBe(true);
    }
  });

  it('rejects multi-character tokens that are not arrow keys (i.e. modifier combos)', () => {
    expect(isValidKeyToken('Shift+u')).toBe(false);
    expect(isValidKeyToken('Enter')).toBe(false);
    expect(isValidKeyToken('')).toBe(false);
  });

  it('rejects the space bar — reserved for the timer (ARCHITECTURE.md §8 / timer/useTimerKeys.ts)', () => {
    expect(isValidKeyToken(' ')).toBe(false);
  });
});

describe('KeyBindingsSchema', () => {
  it('rejects a document missing a move', () => {
    const doc = defaultKeyBindingsDoc();
    const rest = Object.fromEntries(Object.entries(doc.bindings).filter(([id]) => id !== 'U'));
    const result = KeyBindingsSchema.safeParse({ ...doc, bindings: rest });
    expect(result.success).toBe(false);
  });

  it('rejects a document with an unknown move id', () => {
    const doc = defaultKeyBindingsDoc();
    const result = KeyBindingsSchema.safeParse({
      ...doc,
      bindings: { ...doc.bindings, M: 'z' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects a document with two moves bound to the same key', () => {
    const doc = defaultKeyBindingsDoc();
    const result = KeyBindingsSchema.safeParse({
      ...doc,
      bindings: { ...doc.bindings, D: doc.bindings.U },
    });
    expect(result.success).toBe(false);
  });

  it('rejects a document with an invalid key token', () => {
    const doc = defaultKeyBindingsDoc();
    const result = KeyBindingsSchema.safeParse({
      ...doc,
      bindings: { ...doc.bindings, U: 'Shift+u' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects an unknown schemaVersion', () => {
    const doc = defaultKeyBindingsDoc();
    const result = KeyBindingsSchema.safeParse({ ...doc, schemaVersion: 2 });
    expect(result.success).toBe(false);
  });
});

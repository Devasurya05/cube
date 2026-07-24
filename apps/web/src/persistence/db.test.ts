import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { _resetDbForTests, openCubeDB, type StoredAttempt, type StoredSession } from './db';

function freshIndexedDb(): void {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
}

beforeEach(() => {
  freshIndexedDb();
});

describe('openCubeDB', () => {
  it('creates the sessions and attempts stores, with attempts indexed by-sessionId and by-createdAt', async () => {
    const db = await openCubeDB();
    expect(db.objectStoreNames.contains('sessions')).toBe(true);
    expect(db.objectStoreNames.contains('attempts')).toBe(true);
    const tx = db.transaction('attempts');
    expect(tx.store.indexNames.contains('by-sessionId')).toBe(true);
    expect(tx.store.indexNames.contains('by-createdAt')).toBe(true);
  });

  it('reuses one cached connection across repeated calls', async () => {
    const first = await openCubeDB();
    const second = await openCubeDB();
    expect(first).toBe(second);
  });

  it('migrates a real v1 database to v2 without losing data (ROADMAP.md Phase 4 upgrade-path checklist item)', async () => {
    // Build a v1 database exactly as v1 of db.ts would have: sessions +
    // attempts stores, attempts indexed only by-sessionId — no
    // by-createdAt index yet.
    const v1 = await openDB('cube-db', 1, {
      upgrade(db) {
        db.createObjectStore('sessions', { keyPath: 'id' });
        const attempts = db.createObjectStore('attempts', { keyPath: 'id' });
        attempts.createIndex('by-sessionId', 'sessionId');
      },
    });

    const session: StoredSession = {
      id: 'session-1',
      name: 'Main',
      createdAt: 1_000,
      archived: false,
    };
    const attempt: StoredAttempt = {
      id: 'attempt-1',
      sessionId: 'session-1',
      events: [],
      createdAt: 2_000,
      status: 'completed',
      timeMs: 12_345,
      penalty: 'OK',
      resultMs: 12_345,
    };
    await v1.put('sessions', session);
    await v1.put('attempts', attempt);
    v1.close();

    // Now open with the real, current (v2) db.ts code against the same
    // underlying fake IndexedDB — this exercises the real upgrade()
    // callback's oldVersion=1 -> newVersion=2 path.
    _resetDbForTests();
    const db2 = await openCubeDB();

    expect(await db2.get('sessions', 'session-1')).toEqual(session);
    expect(await db2.get('attempts', 'attempt-1')).toEqual(attempt);

    const tx = db2.transaction('attempts');
    expect(tx.store.indexNames.contains('by-createdAt')).toBe(true);
    const byCreatedAt = await tx.store.index('by-createdAt').getAll();
    expect(byCreatedAt).toEqual([attempt]);
  });
});

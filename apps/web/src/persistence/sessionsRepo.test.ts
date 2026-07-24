import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { getAllSessions, getSession, putSession } from './sessionsRepo';
import { _resetDbForTests, type StoredSession } from './db';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
});

function session(overrides: Partial<StoredSession> = {}): StoredSession {
  return { id: 's1', name: 'Main', createdAt: 1_000, archived: false, ...overrides };
}

describe('sessionsRepo', () => {
  it('round-trips a session through put/get', async () => {
    const s = session();
    await putSession(s);
    expect(await getSession('s1')).toEqual(s);
  });

  it('returns undefined for a missing session', async () => {
    expect(await getSession('missing')).toBeUndefined();
  });

  it('lists all sessions', async () => {
    await putSession(session({ id: 's1', name: 'Main' }));
    await putSession(session({ id: 's2', name: 'Warmup' }));
    const all = await getAllSessions();
    expect(all.map((s) => s.id).sort()).toEqual(['s1', 's2']);
  });

  it('put overwrites an existing session by id', async () => {
    await putSession(session({ id: 's1', name: 'Main' }));
    await putSession(session({ id: 's1', name: 'Renamed', archived: true }));
    expect(await getSession('s1')).toEqual(session({ id: 's1', name: 'Renamed', archived: true }));
  });
});

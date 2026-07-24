import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteAttempt,
  getAttempt,
  getAttemptsForSession,
  getInProgressAttempts,
  putAttempt,
} from './attemptsRepo';
import { _resetDbForTests, type StoredAttempt } from './db';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
});

function attempt(overrides: Partial<StoredAttempt> = {}): StoredAttempt {
  return {
    id: 'a1',
    sessionId: 's1',
    events: [],
    createdAt: 1_000,
    status: 'completed',
    timeMs: 10_000,
    penalty: 'OK',
    resultMs: 10_000,
    ...overrides,
  };
}

describe('attemptsRepo', () => {
  it('round-trips an attempt through put/get', async () => {
    const a = attempt();
    await putAttempt(a);
    expect(await getAttempt('a1')).toEqual(a);
  });

  it('returns undefined for a missing attempt', async () => {
    expect(await getAttempt('missing')).toBeUndefined();
  });

  it('finds attempts by session, ignoring other sessions', async () => {
    await putAttempt(attempt({ id: 'a1', sessionId: 's1' }));
    await putAttempt(attempt({ id: 'a2', sessionId: 's1' }));
    await putAttempt(attempt({ id: 'a3', sessionId: 's2' }));
    const forS1 = await getAttemptsForSession('s1');
    expect(forS1.map((a) => a.id).sort()).toEqual(['a1', 'a2']);
  });

  it('finds only in-progress attempts, for startup abort recovery', async () => {
    await putAttempt(attempt({ id: 'done', status: 'completed' }));
    await putAttempt(attempt({ id: 'live', status: 'in-progress' }));
    await putAttempt(attempt({ id: 'gone', status: 'aborted' }));
    const inProgress = await getInProgressAttempts();
    expect(inProgress.map((a) => a.id)).toEqual(['live']);
  });

  it('deletes an attempt', async () => {
    await putAttempt(attempt());
    await deleteAttempt('a1');
    expect(await getAttempt('a1')).toBeUndefined();
  });
});

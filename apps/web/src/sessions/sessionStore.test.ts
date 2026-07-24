import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { putAttempt } from '../persistence/attemptsRepo';
import { _resetDbForTests, type StoredAttempt } from '../persistence/db';
import { useSessionStore } from './sessionStore';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  _resetDbForTests();
  localStorage.clear();
  useSessionStore.setState({
    sessions: [],
    currentSessionId: crypto.randomUUID(),
    results: [],
    ready: false,
  });
});

function attempt(overrides: Partial<StoredAttempt> = {}): StoredAttempt {
  return {
    id: crypto.randomUUID(),
    sessionId: useSessionStore.getState().currentSessionId,
    events: [],
    createdAt: Date.now(),
    status: 'completed',
    timeMs: 10_000,
    penalty: 'OK',
    resultMs: 10_000,
    ...overrides,
  };
}

describe('useSessionStore.initialize', () => {
  it('bootstraps a default session on a fresh database', async () => {
    await useSessionStore.getState().initialize();
    const state = useSessionStore.getState();
    expect(state.ready).toBe(true);
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0]!.name).toBe('Main');
    expect(state.currentSessionId).toBe(state.sessions[0]!.id);
    expect(state.results).toEqual([]);
  });

  it('resumes the last-used session id from localStorage when it still exists', async () => {
    // Simulate a prior visit: seed two sessions directly, remember the second as "last used".
    await useSessionStore.getState().createSession('First');
    const firstId = useSessionStore.getState().currentSessionId;
    await useSessionStore.getState().createSession('Second');
    const secondId = useSessionStore.getState().currentSessionId;
    expect(secondId).not.toBe(firstId);
    localStorage.setItem('cube.lastSessionId', secondId);

    // Fresh store state, as if the app just reloaded.
    useSessionStore.setState({
      sessions: [],
      currentSessionId: crypto.randomUUID(),
      results: [],
      ready: false,
    });
    await useSessionStore.getState().initialize();
    expect(useSessionStore.getState().currentSessionId).toBe(secondId);
    expect(useSessionStore.getState().sessions).toHaveLength(2);
  });

  it('loads only completed/aborted results for the resolved session, chronologically, excluding in-progress', async () => {
    await useSessionStore.getState().initialize();
    const sessionId = useSessionStore.getState().currentSessionId;
    await putAttempt(attempt({ id: 'a', sessionId, createdAt: 2_000 }));
    await putAttempt(attempt({ id: 'b', sessionId, createdAt: 1_000 }));
    await putAttempt(
      attempt({ id: 'c', sessionId, status: 'in-progress', timeMs: null, resultMs: null }),
    );

    useSessionStore.setState({ ready: false });
    await useSessionStore.getState().initialize();
    expect(useSessionStore.getState().results.map((r) => r.id)).toEqual(['b', 'a']);
  });
});

describe('useSessionStore.createSession / switchSession', () => {
  it('createSession persists a new session, makes it current, and clears results', async () => {
    await useSessionStore.getState().initialize();
    await putAttempt(attempt());
    useSessionStore.setState({ results: [attempt()] });

    await useSessionStore.getState().createSession('Warmup');
    const state = useSessionStore.getState();
    expect(state.sessions.some((s) => s.name === 'Warmup')).toBe(true);
    expect(state.sessions.find((s) => s.id === state.currentSessionId)?.name).toBe('Warmup');
    expect(state.results).toEqual([]);
  });

  it('switchSession loads that session results and remembers it as last-used', async () => {
    await useSessionStore.getState().initialize();
    const mainId = useSessionStore.getState().currentSessionId;
    await putAttempt(attempt({ id: 'main-1', sessionId: mainId }));

    await useSessionStore.getState().createSession('Warmup');
    const warmupId = useSessionStore.getState().currentSessionId;
    await putAttempt(attempt({ id: 'warmup-1', sessionId: warmupId }));

    await useSessionStore.getState().switchSession(mainId);
    expect(useSessionStore.getState().currentSessionId).toBe(mainId);
    expect(useSessionStore.getState().results.map((r) => r.id)).toEqual(['main-1']);
    expect(localStorage.getItem('cube.lastSessionId')).toBe(mainId);
  });

  it('switchSession to the already-current session is a no-op', async () => {
    await useSessionStore.getState().initialize();
    const id = useSessionStore.getState().currentSessionId;
    await useSessionStore.getState().switchSession(id);
    expect(useSessionStore.getState().currentSessionId).toBe(id);
  });
});

describe('useSessionStore.archiveSession', () => {
  it('marks a non-active session archived without switching', async () => {
    await useSessionStore.getState().initialize();
    const mainId = useSessionStore.getState().currentSessionId;
    await useSessionStore.getState().createSession('Warmup');
    const warmupId = useSessionStore.getState().currentSessionId;
    await useSessionStore.getState().switchSession(mainId);

    await useSessionStore.getState().archiveSession(warmupId);
    const state = useSessionStore.getState();
    expect(state.sessions.find((s) => s.id === warmupId)?.archived).toBe(true);
    expect(state.currentSessionId).toBe(mainId);
  });

  it('archiving the active session falls back to another non-archived session', async () => {
    await useSessionStore.getState().initialize();
    const mainId = useSessionStore.getState().currentSessionId;
    await useSessionStore.getState().createSession('Warmup');

    await useSessionStore.getState().archiveSession(mainId);
    const state = useSessionStore.getState();
    expect(state.sessions.find((s) => s.id === mainId)?.archived).toBe(true);
    expect(state.currentSessionId).not.toBe(mainId);
  });

  it('archiving the only remaining session creates a fresh default session', async () => {
    await useSessionStore.getState().initialize();
    const onlyId = useSessionStore.getState().currentSessionId;

    await useSessionStore.getState().archiveSession(onlyId);
    const state = useSessionStore.getState();
    expect(state.currentSessionId).not.toBe(onlyId);
    expect(state.sessions.find((s) => s.id === state.currentSessionId)?.archived).toBe(false);
  });
});

describe('useSessionStore.recordResult', () => {
  it('appends a result for the current session', async () => {
    await useSessionStore.getState().initialize();
    const sessionId = useSessionStore.getState().currentSessionId;
    useSessionStore.getState().recordResult(attempt({ id: 'live', sessionId }));
    expect(useSessionStore.getState().results.map((r) => r.id)).toEqual(['live']);
  });

  it('ignores a result for a different session', async () => {
    await useSessionStore.getState().initialize();
    useSessionStore.getState().recordResult(attempt({ id: 'other', sessionId: 'not-current' }));
    expect(useSessionStore.getState().results).toEqual([]);
  });
});

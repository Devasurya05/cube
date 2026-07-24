import { create } from 'zustand';
import { getAttemptsForSession } from '../persistence/attemptsRepo';
import type { StoredAttempt, StoredSession } from '../persistence/db';
import { getAllSessions, putSession } from '../persistence/sessionsRepo';

const LAST_SESSION_STORAGE_KEY = 'cube.lastSessionId';
const DEFAULT_SESSION_NAME = 'Main';

function hasLocalStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

function readLastSessionId(): string | null {
  if (!hasLocalStorage()) return null;
  return localStorage.getItem(LAST_SESSION_STORAGE_KEY);
}

function writeLastSessionId(id: string): void {
  if (!hasLocalStorage()) return;
  localStorage.setItem(LAST_SESSION_STORAGE_KEY, id);
}

function newSessionId(): string {
  return crypto.randomUUID();
}

async function loadResultsFor(sessionId: string): Promise<StoredAttempt[]> {
  const all = await getAttemptsForSession(sessionId);
  // in-progress records are recovery bookkeeping, not stats/history input —
  // they're finalized to 'completed'/'aborted' before ever reaching here in
  // normal operation (see timer/attemptRecovery.ts for the reload case).
  return all.filter((a) => a.status !== 'in-progress').sort((a, b) => a.createdAt - b.createdAt);
}

interface SessionStoreState {
  readonly sessions: readonly StoredSession[];
  readonly currentSessionId: string;
  /** Completed/aborted attempts for currentSessionId, chronological (oldest first) — the direct input to stats/stats.ts. */
  readonly results: readonly StoredAttempt[];
  /** True once the initial IndexedDB bootstrap (or session switch) has resolved. */
  readonly ready: boolean;
  initialize: () => Promise<void>;
  createSession: (name: string) => Promise<void>;
  switchSession: (id: string) => Promise<void>;
  archiveSession: (id: string) => Promise<void>;
  /** Called by timer/timerStore.ts right after persisting a finalized attempt, so the UI updates without a full IndexedDB re-read. */
  recordResult: (attempt: StoredAttempt) => void;
}

export const useSessionStore = create<SessionStoreState>((set, get) => ({
  sessions: [],
  // A synchronous fallback id is always available immediately (IndexedDB
  // access is inherently async) — initialize() reconciles it against
  // storage/IDB shortly after mount. See useTimerKeys.ts's `ready` guard for
  // why this brief window can't actually be exploited by a real user.
  currentSessionId: readLastSessionId() ?? newSessionId(),
  results: [],
  ready: false,

  initialize: async () => {
    let sessions = await getAllSessions();
    if (sessions.length === 0) {
      const initial: StoredSession = {
        id: get().currentSessionId,
        name: DEFAULT_SESSION_NAME,
        createdAt: Date.now(),
        archived: false,
      };
      await putSession(initial);
      sessions = [initial];
    }
    const lastId = readLastSessionId();
    const currentId = sessions.some((s) => s.id === lastId) ? lastId! : sessions[0]!.id;
    writeLastSessionId(currentId);
    const results = await loadResultsFor(currentId);
    set({ sessions, currentSessionId: currentId, results, ready: true });
  },

  createSession: async (name) => {
    const session: StoredSession = {
      id: newSessionId(),
      name,
      createdAt: Date.now(),
      archived: false,
    };
    await putSession(session);
    writeLastSessionId(session.id);
    set((s) => ({
      sessions: [...s.sessions, session],
      currentSessionId: session.id,
      results: [],
    }));
  },

  switchSession: async (id) => {
    if (id === get().currentSessionId) return;
    writeLastSessionId(id);
    const results = await loadResultsFor(id);
    set({ currentSessionId: id, results });
  },

  archiveSession: async (id) => {
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const archived: StoredSession = { ...session, archived: true };
    await putSession(archived);
    set((s) => ({ sessions: s.sessions.map((sess) => (sess.id === id ? archived : sess)) }));

    if (get().currentSessionId !== id) return;
    const remaining = get().sessions.filter((s) => !s.archived);
    if (remaining.length > 0) {
      await get().switchSession(remaining[0]!.id);
    } else {
      await get().createSession(DEFAULT_SESSION_NAME);
    }
  },

  recordResult: (attempt) => {
    if (attempt.sessionId !== get().currentSessionId) return;
    set((s) => ({ results: [...s.results, attempt] }));
  },
}));

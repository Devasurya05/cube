import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AnyAttemptEvent } from 'cube-engine';

export type AttemptStatus = 'in-progress' | 'completed' | 'aborted';
export type Penalty = 'OK' | '+2' | 'DNF';

/**
 * The persisted wrapper around a cube-engine `SolveAttempt` (ARCHITECTURE.md
 * §4.1's `events` array is the source of truth; everything else here is
 * apps/web-owned derived/indexing metadata, computed once at finalize time
 * so stats queries don't need to re-replay every event log on every render).
 */
export interface StoredAttempt {
  readonly id: string;
  readonly sessionId: string;
  readonly events: readonly AnyAttemptEvent[];
  /** Wall-clock creation time (Date.now()), for sorting/display — distinct from the monotonic `t` inside events. */
  readonly createdAt: number;
  readonly status: AttemptStatus;
  /** Raw TIMER_STOPPED - TIMER_STARTED elapsed ms. Null until the attempt has stopped. */
  readonly timeMs: number | null;
  readonly penalty: Penalty;
  /** timeMs adjusted for penalty (timeMs + 2000 for '+2'); null for DNF or not-yet-completed. */
  readonly resultMs: number | null;
}

export interface StoredSession {
  readonly id: string;
  readonly name: string;
  readonly createdAt: number;
  readonly archived: boolean;
}

interface CubeDB extends DBSchema {
  sessions: {
    key: string;
    value: StoredSession;
  };
  attempts: {
    key: string;
    value: StoredAttempt;
    indexes: { 'by-sessionId': string; 'by-createdAt': number };
  };
}

const DB_NAME = 'cube-db';
// v1: sessions + attempts stores, attempts indexed by sessionId.
// v2: adds an index on attempts.createdAt (chronological queries/pagination
// across sessions) without touching existing data — see db.test.ts for the
// migration proof (ROADMAP.md Phase 4: "write v1 data, open with v2 code,
// data survives").
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<CubeDB>> | null = null;

export function openCubeDB(): Promise<IDBPDatabase<CubeDB>> {
  dbPromise ??= openDB<CubeDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore('sessions', { keyPath: 'id' });
        const attempts = db.createObjectStore('attempts', { keyPath: 'id' });
        attempts.createIndex('by-sessionId', 'sessionId');
      }
      if (oldVersion < 2) {
        const attempts = tx.objectStore('attempts');
        attempts.createIndex('by-createdAt', 'createdAt');
      }
    },
  });
  return dbPromise;
}

/** Test-only: clears the cached connection so a fresh openCubeDB() re-opens (and re-runs upgrade against) whatever indexedDB is currently global. */
export function _resetDbForTests(): void {
  dbPromise = null;
}

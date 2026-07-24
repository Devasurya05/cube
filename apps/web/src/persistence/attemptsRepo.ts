import { openCubeDB, type StoredAttempt } from './db';

export async function putAttempt(attempt: StoredAttempt): Promise<void> {
  const db = await openCubeDB();
  await db.put('attempts', attempt);
}

export async function getAttempt(id: string): Promise<StoredAttempt | undefined> {
  const db = await openCubeDB();
  return db.get('attempts', id);
}

export async function getAttemptsForSession(sessionId: string): Promise<StoredAttempt[]> {
  const db = await openCubeDB();
  return db.getAllFromIndex('attempts', 'by-sessionId', sessionId);
}

/** Any attempt left in the 'in-progress' status — i.e. the app closed/reloaded before it reached a terminal state. Used at startup to finalize it as ATTEMPT_ABORTED rather than leaving a dangling or phantom record. */
export async function getInProgressAttempts(): Promise<StoredAttempt[]> {
  const db = await openCubeDB();
  const all = await db.getAll('attempts');
  return all.filter((a) => a.status === 'in-progress');
}

export async function deleteAttempt(id: string): Promise<void> {
  const db = await openCubeDB();
  await db.delete('attempts', id);
}

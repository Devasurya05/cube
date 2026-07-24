import { openCubeDB, type StoredSession } from './db';

export async function putSession(session: StoredSession): Promise<void> {
  const db = await openCubeDB();
  await db.put('sessions', session);
}

export async function getSession(id: string): Promise<StoredSession | undefined> {
  const db = await openCubeDB();
  return db.get('sessions', id);
}

export async function getAllSessions(): Promise<StoredSession[]> {
  const db = await openCubeDB();
  return db.getAll('sessions');
}

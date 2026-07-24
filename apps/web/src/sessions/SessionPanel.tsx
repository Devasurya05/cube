import { useState } from 'react';
import {
  computeAverage,
  computeMean,
  computePersonalBestAverage,
  computePersonalBestSingle,
  computeSingle,
  type SolveResult,
  type StatValue,
} from '../stats/stats';
import { formatElapsedMs } from '../timer/timerDisplay';
import { useTimerStore } from '../timer/timerStore';
import type { StoredAttempt } from '../persistence/db';
import { useSessionStore } from './sessionStore';
import './SessionPanel.css';

function toSolveResults(attempts: readonly StoredAttempt[]): SolveResult[] {
  const results: SolveResult[] = [];
  for (const a of attempts) {
    if (a.status !== 'completed' || a.timeMs === null) continue;
    results.push({ id: a.id, timeMs: a.timeMs, penalty: a.penalty });
  }
  return results;
}

function formatStat(value: StatValue): string {
  if (value === null) return '–';
  if (value === 'DNF') return 'DNF';
  return formatElapsedMs(value);
}

function formatHistoryEntry(attempt: StoredAttempt): string {
  if (attempt.status === 'aborted') return 'Aborted';
  if (attempt.penalty === 'DNF') return 'DNF';
  if (attempt.penalty === '+2') return `${formatElapsedMs(attempt.resultMs!)} (+2)`;
  return formatElapsedMs(attempt.resultMs!);
}

const HISTORY_LIMIT = 20;

/**
 * Session switching/creation/archiving plus the live stats display
 * (ROADMAP.md Phase 4: single/mean/Ao5/Ao12/session-mean/personal-bests,
 * VISION.md §3) and a recent-results history. All the actual arithmetic
 * lives in stats/stats.ts (pure, fixture-tested) — this component only
 * shapes session data into SolveResult[] and renders.
 */
export function SessionPanel() {
  const sessions = useSessionStore((s) => s.sessions);
  const currentSessionId = useSessionStore((s) => s.currentSessionId);
  const results = useSessionStore((s) => s.results);
  const ready = useSessionStore((s) => s.ready);
  const switchSession = useSessionStore((s) => s.switchSession);
  const createSession = useSessionStore((s) => s.createSession);
  const archiveSession = useSessionStore((s) => s.archiveSession);
  const timerPhase = useTimerStore((s) => s.phase);

  const [newSessionName, setNewSessionName] = useState('');

  const attemptActive = timerPhase !== 'idle' && timerPhase !== 'stopped';
  const activeSessions = sessions.filter((s) => !s.archived);
  const solveResults = toSolveResults(results);

  const single = computeSingle(solveResults);
  const sessionMean = computeMean(solveResults);
  const ao5 = computeAverage(solveResults, 5);
  const ao12 = computeAverage(solveResults, 12);
  const pbSingle = computePersonalBestSingle(solveResults);
  const pbAo5 = computePersonalBestAverage(solveResults, 5);
  const pbAo12 = computePersonalBestAverage(solveResults, 12);

  function handleCreateSession(): void {
    const name = newSessionName.trim();
    if (name.length === 0) return;
    void createSession(name);
    setNewSessionName('');
  }

  if (!ready) {
    return (
      <div className="session-panel" aria-label="Session and stats">
        <p>Loading sessions…</p>
      </div>
    );
  }

  return (
    <div className="session-panel" aria-label="Session and stats">
      <div className="session-panel__row">
        <label>
          Session
          <select
            value={currentSessionId}
            disabled={attemptActive}
            onChange={(e) => void switchSession(e.target.value)}
          >
            {activeSessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={attemptActive || activeSessions.length <= 1}
          onClick={() => void archiveSession(currentSessionId)}
        >
          Archive session
        </button>
        <input
          type="text"
          placeholder="New session name"
          value={newSessionName}
          disabled={attemptActive}
          onChange={(e) => setNewSessionName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleCreateSession();
          }}
        />
        <button type="button" disabled={attemptActive} onClick={handleCreateSession}>
          New session
        </button>
      </div>

      <dl className="session-panel__stats">
        <div>
          <dt>Single</dt>
          <dd>{formatStat(single)}</dd>
        </div>
        <div>
          <dt>Ao5</dt>
          <dd>{formatStat(ao5)}</dd>
        </div>
        <div>
          <dt>Ao12</dt>
          <dd>{formatStat(ao12)}</dd>
        </div>
        <div>
          <dt>Session mean</dt>
          <dd>{formatStat(sessionMean)}</dd>
        </div>
        <div>
          <dt>PB single</dt>
          <dd>{formatStat(pbSingle)}</dd>
        </div>
        <div>
          <dt>PB Ao5</dt>
          <dd>{formatStat(pbAo5)}</dd>
        </div>
        <div>
          <dt>PB Ao12</dt>
          <dd>{formatStat(pbAo12)}</dd>
        </div>
      </dl>

      <ol className="session-panel__history" aria-label="Recent results">
        {results
          .slice(-HISTORY_LIMIT)
          .reverse()
          .map((a) => (
            <li
              key={a.id}
              className={a.status === 'aborted' ? 'session-panel__history-aborted' : ''}
            >
              {formatHistoryEntry(a)}
            </li>
          ))}
      </ol>
    </div>
  );
}

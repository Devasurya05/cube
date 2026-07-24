import { useEffect, useState } from 'react';
import {
  computeTimerDisplay,
  formatElapsedMs,
  formatMainDisplay,
  formatResultAnnouncement,
} from './timerDisplay';
import type { TimerPhase } from './timerPhase';
import { getCurrentAttemptEvents, getElapsedT, useTimerStore } from './timerStore';
import './Timer.css';

const HINTS: Record<TimerPhase, string> = {
  idle: 'Hold Space to scramble and start inspection',
  inspecting: 'Keep holding Space to arm',
  armed: 'Release to start!',
  running: 'Press Space, Enter, or Escape to stop',
  stopped: 'Hold Space for your next solve',
};

/**
 * The WCA-style timer surface (ARCHITECTURE.md §8): scramble, a live
 * inspection countdown / elapsed stopwatch (ticked via requestAnimationFrame,
 * reading timer/timerStore.ts's non-reactive getElapsedT() rather than
 * putting per-frame state in the store), and the last result. All display
 * math is delegated to the pure, independently-tested timer/timerDisplay.ts
 * — this component only renders. Keyboard control is wired separately via
 * useTimerKeys.ts (mounted once near the app root, like useKeyboardInput).
 */
export function Timer() {
  const phase = useTimerStore((s) => s.phase);
  const scrambleAlg = useTimerStore((s) => s.scrambleAlg);
  const lastResult = useTimerStore((s) => s.lastResult);
  const [, forceTick] = useState(0);

  useEffect(() => {
    if (phase !== 'inspecting' && phase !== 'armed' && phase !== 'running') return undefined;
    let rafId: number;
    const tick = (): void => {
      forceTick((n) => n + 1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  const display = computeTimerDisplay(phase, getCurrentAttemptEvents(), getElapsedT());
  const overrun = display.inspectionRemainingMs !== null && display.inspectionRemainingMs < 0;
  const showScramble = (phase === 'inspecting' || phase === 'armed') && scrambleAlg;

  return (
    <div className={`timer timer--${phase}`}>
      {showScramble ? <p className="timer__scramble">{scrambleAlg}</p> : null}

      <p className="timer__display" aria-hidden="true">
        {formatMainDisplay(phase, display, lastResult)}
      </p>

      {phase === 'stopped' && lastResult && lastResult.penalty === '+2' ? (
        <p className="timer__penalty">+2 ({formatElapsedMs(lastResult.timeMs)} raw)</p>
      ) : null}
      {phase === 'armed' && overrun ? <p className="timer__overrun">Inspection overrun</p> : null}

      <p className="timer__hint">{HINTS[phase]}</p>

      <p role="status" aria-live="polite" className="sr-only">
        {formatResultAnnouncement(lastResult)}
      </p>
    </div>
  );
}

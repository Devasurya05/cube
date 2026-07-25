import { useEffect, useRef, useState } from 'react';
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

function isTickingPhase(phase: TimerPhase): boolean {
  return phase === 'inspecting' || phase === 'armed' || phase === 'running';
}

/**
 * The WCA-style timer surface (ARCHITECTURE.md §8): scramble, a live
 * inspection countdown / elapsed stopwatch, and the last result. All
 * display math is delegated to the pure, independently-tested
 * timer/timerDisplay.ts — this component only renders. Keyboard control is
 * wired separately via useTimerKeys.ts (mounted once near the app root,
 * like useKeyboardInput).
 *
 * The ticking number itself is written directly to the DOM from inside the
 * requestAnimationFrame loop (`displayRef`), not through React state —
 * during a running solve this fires ~60 times a second, and routing it
 * through `setState` would re-render the whole Timer subtree every frame
 * for the whole solve. Same rationale, same pattern, as
 * scene/useTurnAnimation.ts's `angleRef` (Session 11 polish pass). The
 * inspection-overrun flag stays real React state (`overrun`) because it
 * only actually changes value once per attempt (false -> true, at most) —
 * React bails out of re-rendering on a same-value `setState`, so calling
 * it every tick costs nothing until the one frame it actually flips.
 */
export function Timer() {
  const phase = useTimerStore((s) => s.phase);
  const scrambleAlg = useTimerStore((s) => s.scrambleAlg);
  const lastResult = useTimerStore((s) => s.lastResult);
  const displayRef = useRef<HTMLParagraphElement>(null);
  const [overrun, setOverrun] = useState(false);

  useEffect(() => {
    if (!isTickingPhase(phase)) return undefined;
    let rafId: number;
    const tick = (): void => {
      const display = computeTimerDisplay(phase, getCurrentAttemptEvents(), getElapsedT());
      if (displayRef.current) {
        displayRef.current.textContent = formatMainDisplay(phase, display, lastResult);
      }
      setOverrun(display.inspectionRemainingMs !== null && display.inspectionRemainingMs < 0);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, lastResult]);

  // Only reached on an actual React render (mount, or a real phase/
  // scrambleAlg/lastResult transition) — the ticking loop above updates
  // the DOM directly in between, without re-rendering.
  const display = computeTimerDisplay(phase, getCurrentAttemptEvents(), getElapsedT());
  const showScramble = (phase === 'inspecting' || phase === 'armed') && scrambleAlg;

  return (
    <div className={`timer timer--${phase}`}>
      {showScramble ? <p className="timer__scramble">{scrambleAlg}</p> : null}

      <p className="timer__display" aria-hidden="true" ref={displayRef}>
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

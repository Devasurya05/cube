import { useEffect } from 'react';
import type { Move } from 'cube-engine';
import { useGamepadInput } from './input/useGamepadInput';
import { useKeyboardInput } from './input/useKeyboardInput';
import { recoverAbortedAttempts } from './timer/attemptRecovery';
import { Timer } from './timer/Timer';
import { useTimerKeys } from './timer/useTimerKeys';
import { CubeScene } from './scene/CubeScene';
import { SessionPanel } from './sessions/SessionPanel';
import { useSessionStore } from './sessions/sessionStore';
import { SettingsPanel } from './settings/SettingsPanel';
import { SolvedAnnouncer } from './status/SolvedAnnouncer';
import { useCubeStore } from './store/cubeStore';
import { useSettingsStore } from './store/settingsStore';
import { ThemeProvider } from './theme/ThemeContext';
import './App.css';

export function App() {
  const dispatchMove = useCubeStore((s) => s.dispatchMove);
  useKeyboardInput();
  useGamepadInput();
  useTimerKeys();

  useEffect(() => {
    // Order matters: finalize any attempt interrupted by a prior reload as
    // ATTEMPT_ABORTED *before* the session store loads its results, so a
    // just-recovered attempt shows up as "Aborted" rather than being
    // silently omitted this one time (ROADMAP.md Phase 4).
    void recoverAbortedAttempts().then(() => useSessionStore.getState().initialize());
  }, []);

  // Touch/mouse sticker-swipe input (scene/useStickerSwipeGesture.ts) calls
  // this callback directly and has no reason to know about the timer —
  // suppression is enforced here, at the same composition boundary that
  // already owns the dispatchMove wiring, mirroring how
  // input/useKeyboardInput.ts and input/useGamepadInput.ts each check
  // settingsStore.inputSuppressed themselves before dispatching.
  function handleStickerMove(move: Move): void {
    if (useSettingsStore.getState().inputSuppressed) return;
    dispatchMove(move);
  }

  return (
    <ThemeProvider>
      <div className="app">
        <CubeScene onStickerMove={handleStickerMove} />
        <Timer />
        <SessionPanel />
        <SettingsPanel />
        <SolvedAnnouncer />
      </div>
    </ThemeProvider>
  );
}

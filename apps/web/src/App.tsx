import { useEffect } from 'react';
import { dispatchMoveFromInput } from './input/dispatchMoveFromInput';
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
import { ThemeProvider } from './theme/ThemeContext';
import './App.css';

export function App() {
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

  return (
    <ThemeProvider>
      <div className="app">
        {/* Touch/mouse drag input (scene/useStickerDragGesture.ts)
            calls this directly and has no reason to know about the timer —
            dispatchMoveFromInput is the same shared gate keyboard and
            gamepad input use, so all three input methods enforce
            settingsStore.inputSuppressed identically, in one place. */}
        <CubeScene onStickerMove={dispatchMoveFromInput} />
        <Timer />
        <SessionPanel />
        <SettingsPanel />
        <SolvedAnnouncer />
      </div>
    </ThemeProvider>
  );
}

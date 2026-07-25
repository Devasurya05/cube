import { useState } from 'react';
import { ControlsReference } from '../controls/ControlsReference';
import { KeybindEditor } from '../input/KeybindEditor';
import { useKeybindStore } from '../input/keybindStore';
import { useCubeStore } from '../store/cubeStore';
import { useReducedMotion, useSettingsStore } from '../store/settingsStore';
import { useTimerStore } from '../timer/timerStore';
import { useCubeTheme } from '../theme/ThemeContext';
import { THEMES } from '../theme/themes';
import './SettingsPanel.css';

/**
 * Permanent controls surface (ROADMAP.md Phase 3 replaces the temporary
 * Phase 2 dev panel with this): scramble/reset, theme, reduced motion, and
 * the keybind editor. Real cube input (keyboard/touch/gamepad, all wired
 * in `App.tsx`) is now how moves are actually made — this panel is for
 * session controls and preferences, not per-move buttons.
 */
export function SettingsPanel() {
  const scramble = useCubeStore((s) => s.scramble);
  const reset = useCubeStore((s) => s.reset);
  const reducedMotion = useReducedMotion();
  const toggleReducedMotion = useSettingsStore((s) => s.toggleReducedMotion);
  const inspectionEnabled = useSettingsStore((s) => s.inspectionEnabled);
  const toggleInspectionEnabled = useSettingsStore((s) => s.toggleInspectionEnabled);
  const settingsStorageWasReset = useSettingsStore((s) => s.storageWasReset);
  const dismissSettingsStorageNotice = useSettingsStore((s) => s.dismissStorageNotice);
  const { theme, setThemeId } = useCubeTheme();
  const [keybindsOpen, setKeybindsOpen] = useState(false);
  const [controlsRefOpen, setControlsRefOpen] = useState(false);
  const storageWasReset = useKeybindStore((s) => s.storageWasReset);
  const dismissStorageNotice = useKeybindStore((s) => s.dismissStorageNotice);
  const timerPhase = useTimerStore((s) => s.phase);

  // The free-play Scramble/Reset buttons predate the Phase 4 timer and
  // still work exactly as before outside a timed attempt — but firing
  // either one *during* inspecting/armed/running would corrupt the
  // in-progress SolveAttempt (a reset mid-solve could never replay back to
  // a solved state; a fresh scramble mid-attempt invalidates the one
  // ATTEMPT_CREATED already committed to). Disabled for the same window
  // timer/SessionPanel.tsx disables session switching for.
  const attemptActive = timerPhase !== 'idle' && timerPhase !== 'stopped';

  return (
    <div className="settings-panel" aria-label="Cube settings">
      {storageWasReset && (
        <p role="status" className="settings-panel__notice">
          Your saved keybinds couldn&rsquo;t be loaded, so defaults were restored.
          <button type="button" onClick={dismissStorageNotice}>
            Dismiss
          </button>
        </p>
      )}
      {settingsStorageWasReset && (
        <p role="status" className="settings-panel__notice">
          Your saved preferences couldn&rsquo;t be loaded, so defaults were restored.
          <button type="button" onClick={dismissSettingsStorageNotice}>
            Dismiss
          </button>
        </p>
      )}
      <div className="settings-panel__row">
        <button type="button" disabled={attemptActive} onClick={() => scramble(Date.now())}>
          Scramble
        </button>
        <button type="button" disabled={attemptActive} onClick={() => reset()}>
          Reset
        </button>
        <label>
          <input type="checkbox" checked={reducedMotion} onChange={toggleReducedMotion} />
          Reduced motion
        </label>
        <label>
          <input type="checkbox" checked={inspectionEnabled} onChange={toggleInspectionEnabled} />
          15s inspection
        </label>
        <label>
          Theme
          <select value={theme.id} onChange={(e) => setThemeId(e.target.value)}>
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setControlsRefOpen((open) => !open)}
          aria-expanded={controlsRefOpen}
        >
          Controls {controlsRefOpen ? '▲' : '▼'}
        </button>
        <button
          type="button"
          onClick={() => setKeybindsOpen((open) => !open)}
          aria-expanded={keybindsOpen}
        >
          Keybinds {keybindsOpen ? '▲' : '▼'}
        </button>
      </div>
      {controlsRefOpen ? <ControlsReference /> : null}
      {keybindsOpen ? <KeybindEditor /> : null}
    </div>
  );
}

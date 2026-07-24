import { useState } from 'react';
import { KeybindEditor } from '../input/KeybindEditor';
import { useCubeStore } from '../store/cubeStore';
import { useReducedMotion, useSettingsStore } from '../store/settingsStore';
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
  const { theme, setThemeId } = useCubeTheme();
  const [keybindsOpen, setKeybindsOpen] = useState(false);

  return (
    <div className="settings-panel" aria-label="Cube settings">
      <div className="settings-panel__row">
        <button type="button" onClick={() => scramble(Date.now())}>
          Scramble
        </button>
        <button type="button" onClick={() => reset()}>
          Reset
        </button>
        <label>
          <input type="checkbox" checked={reducedMotion} onChange={toggleReducedMotion} />
          Reduced motion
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
          onClick={() => setKeybindsOpen((open) => !open)}
          aria-expanded={keybindsOpen}
        >
          Keybinds {keybindsOpen ? '▲' : '▼'}
        </button>
      </div>
      {keybindsOpen ? <KeybindEditor /> : null}
    </div>
  );
}

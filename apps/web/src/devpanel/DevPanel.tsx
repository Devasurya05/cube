import type { MoveBase, MoveSuffix } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { useReducedMotion, useSettingsStore } from '../store/settingsStore';
import { useCubeTheme } from '../theme/ThemeContext';
import { THEMES } from '../theme/themes';
import './DevPanel.css';

const FACE_BASES: readonly MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const ROTATION_BASES: readonly MoveBase[] = ['x', 'y', 'z'];
const SUFFIXES: readonly MoveSuffix[] = [undefined, "'", '2'];

function formatMove(base: MoveBase, suffix: MoveSuffix): string {
  return `${base}${suffix ?? ''}`;
}

/**
 * Temporary control surface for exercising every engine move (ROADMAP.md
 * Phase 2 deliverable). Removed in Phase 3 once real input (keyboard,
 * mouse, touch, gamepad) replaces it.
 */
export function DevPanel() {
  const dispatchMove = useCubeStore((s) => s.dispatchMove);
  const scramble = useCubeStore((s) => s.scramble);
  const reset = useCubeStore((s) => s.reset);
  const reducedMotion = useReducedMotion();
  const toggleReducedMotion = useSettingsStore((s) => s.toggleReducedMotion);
  const { theme, setThemeId } = useCubeTheme();

  return (
    <div className="dev-panel" aria-label="Temporary developer move panel">
      <p className="dev-panel__note">Temporary dev panel — removed in Phase 3.</p>

      <div className="dev-panel__grid">
        {[...FACE_BASES, ...ROTATION_BASES].map((base) => (
          <div key={base} className="dev-panel__row">
            {SUFFIXES.map((suffix) => (
              <button
                key={suffix ?? 'plain'}
                type="button"
                onClick={() => dispatchMove({ base, suffix })}
              >
                {formatMove(base, suffix)}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="dev-panel__actions">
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
      </div>
    </div>
  );
}

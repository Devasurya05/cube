import { useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ALL_MOVE_IDS } from './moveIds';
import { useKeybindStore } from './keybindStore';
import { isValidKeyToken } from './keymap';
import './KeybindEditor.css';

const ARROW_KEY_GLYPHS: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

/** Shared with `controls/ControlsReference.tsx` — the one place a bound key's display glyph is computed, so both surfaces show the arrow-key glyphs identically. */
export function keyLabel(key: string): string {
  if (key === ' ') return 'Space';
  return ARROW_KEY_GLYPHS[key] ?? key;
}

const SLICE_BASES: ReadonlySet<string> = new Set(['M', 'E', 'S']);
const ROTATION_BASES: ReadonlySet<string> = new Set(['x', 'y', 'z']);

type Section = 'Face turns' | 'Slice moves' | 'Cube rotations';

/** Which section a move id belongs in — every base is a single character, so `id[0]` is the base regardless of suffix. Purely presentational grouping of the existing, already base-then-suffix-ordered ALL_MOVE_IDS; no change to the underlying move/key data model. */
function sectionFor(id: string): Section {
  const base = id.charAt(0);
  if (SLICE_BASES.has(base)) return 'Slice moves';
  if (ROTATION_BASES.has(base)) return 'Cube rotations';
  return 'Face turns';
}

/** ALL_MOVE_IDS grouped into its 3 sections, computed once at module load (the grouping is static — it only depends on which moves exist, not on any per-render state). */
const SECTIONS: ReadonlyArray<{ readonly label: Section; readonly ids: readonly string[] }> = (
  ['Face turns', 'Slice moves', 'Cube rotations'] as const
).map((label) => ({ label, ids: ALL_MOVE_IDS.filter((id) => sectionFor(id) === label) }));

/**
 * Keybind editor (ARCHITECTURE.md §7 / ROADMAP.md Phase 3): lists all 36
 * moves, lets the user capture a new key per move with inline conflict
 * rejection, and exports/imports the whole keymap as Zod-validated JSON.
 * Every mutation goes through `useKeybindStore`, which only ever applies a
 * change once it's already conflict-free — there is no "save" step that
 * can persist an invalid state.
 */
export function KeybindEditor() {
  const bindings = useKeybindStore((s) => s.bindings);
  const rebind = useKeybindStore((s) => s.rebind);
  const resetToDefault = useKeybindStore((s) => s.resetToDefault);
  const exportToJson = useKeybindStore((s) => s.exportToJson);
  const importFromJson = useKeybindStore((s) => s.importFromJson);

  const [listeningFor, setListeningFor] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  function startListening(id: string): void {
    setConflictError(null);
    setListeningFor(id);
  }

  function handleCaptureKeyDown(event: ReactKeyboardEvent<HTMLInputElement>, id: string): void {
    event.preventDefault();
    if (event.key === 'Escape') {
      setListeningFor(null);
      return;
    }
    if (!isValidKeyToken(event.key)) {
      const reason =
        event.key === ' '
          ? 'Space is reserved for the timer'
          : 'only a single key with no modifiers, or an arrow key, is allowed';
      setConflictError(`"${keyLabel(event.key)}" can't be bound — ${reason}.`);
      return;
    }
    const result = rebind(id, event.key);
    if (!result.ok) {
      setConflictError(`"${keyLabel(event.key)}" is already bound to ${result.conflictWith}.`);
      return;
    }
    setConflictError(null);
    setListeningFor(null);
  }

  function handleExport(): void {
    const json = exportToJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cube-keybindings.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleImportChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    event.target.value = ''; // allow re-importing the same filename later
    if (!file) return;
    // FileReader rather than Blob.text(): broader support (including the
    // jsdom test environment, which doesn't implement Blob.text()).
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = importFromJson(text);
      setImportError(result.ok ? null : result.error);
    };
    reader.onerror = () => setImportError('Could not read the selected file.');
    reader.readAsText(file);
  }

  return (
    <div className="keybind-editor">
      <div className="keybind-editor__header">
        <h3>Keybinds</h3>
        <div className="keybind-editor__actions">
          <button type="button" onClick={handleExport}>
            Export
          </button>
          <label className="keybind-editor__import">
            Import
            <input type="file" accept="application/json" onChange={handleImportChange} />
          </label>
          <button type="button" onClick={() => resetToDefault()}>
            Reset to defaults
          </button>
        </div>
      </div>

      {importError !== null && (
        <p role="alert" className="keybind-editor__error">
          Import failed: {importError}
        </p>
      )}

      {SECTIONS.map(({ label, ids }) => (
        <div key={label} className="keybind-editor__section">
          <h4 className="keybind-editor__section-heading">{label}</h4>
          <ul className="keybind-editor__list">
            {ids.map((id) => (
              <li key={id} className="keybind-editor__row">
                <span className="keybind-editor__move">{id}</span>
                {listeningFor === id ? (
                  <input
                    className="keybind-editor__capture"
                    autoFocus
                    readOnly
                    value="Press a key…"
                    onKeyDown={(event) => handleCaptureKeyDown(event, id)}
                    onBlur={() => setListeningFor(null)}
                    aria-label={`Press a key to bind to move ${id}`}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => startListening(id)}
                    aria-label={`Rebind move ${id}, currently bound to ${keyLabel(bindings[id] ?? '')}`}
                  >
                    {keyLabel(bindings[id] ?? '')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {conflictError !== null && (
        <p role="alert" className="keybind-editor__error">
          {conflictError}
        </p>
      )}
    </div>
  );
}

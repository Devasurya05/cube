import { useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ALL_MOVE_IDS } from './moveIds';
import { useKeybindStore } from './keybindStore';
import { isValidKeyToken } from './keymap';
import './KeybindEditor.css';

function keyLabel(key: string): string {
  if (key === ' ') return 'Space';
  return key;
}

/**
 * Keybind editor (ARCHITECTURE.md §7 / ROADMAP.md Phase 3): lists all 27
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

      <ul className="keybind-editor__list">
        {ALL_MOVE_IDS.map((id) => (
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

      {conflictError !== null && (
        <p role="alert" className="keybind-editor__error">
          {conflictError}
        </p>
      )}
    </div>
  );
}

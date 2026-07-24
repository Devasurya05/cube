import { describe, expect, it, beforeEach } from 'vitest';
import { loadStoredPreferences, useSettingsStore } from './settingsStore';

const STORAGE_KEY = 'cube.preferences';

beforeEach(() => {
  localStorage.clear();
  useSettingsStore.setState({
    reducedMotionOverride: false,
    systemReducedMotion: false,
    inspectionEnabled: true,
    storageWasReset: false,
  });
});

describe('useSettingsStore', () => {
  it('toggleReducedMotion flips the in-app override and persists it', () => {
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(false);
    useSettingsStore.getState().toggleReducedMotion();
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(true);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.reducedMotionOverride).toBe(true);

    useSettingsStore.getState().toggleReducedMotion();
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(false);
  });

  it('setSystemReducedMotion updates independently of the override', () => {
    useSettingsStore.getState().setSystemReducedMotion(true);
    expect(useSettingsStore.getState().systemReducedMotion).toBe(true);
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(false);
  });

  it('setInputSuppressed toggles the input-suppression hook', () => {
    expect(useSettingsStore.getState().inputSuppressed).toBe(false);
    useSettingsStore.getState().setInputSuppressed(true);
    expect(useSettingsStore.getState().inputSuppressed).toBe(true);
    useSettingsStore.getState().setInputSuppressed(false);
    expect(useSettingsStore.getState().inputSuppressed).toBe(false);
  });

  it('toggleInspectionEnabled flips and persists the inspection preference', () => {
    expect(useSettingsStore.getState().inspectionEnabled).toBe(true);
    useSettingsStore.getState().toggleInspectionEnabled();
    expect(useSettingsStore.getState().inspectionEnabled).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored.inspectionEnabled).toBe(false);
  });

  it('dismissStorageNotice clears storageWasReset', () => {
    useSettingsStore.setState({ storageWasReset: true });
    useSettingsStore.getState().dismissStorageNotice();
    expect(useSettingsStore.getState().storageWasReset).toBe(false);
  });
});

describe('loadStoredPreferences', () => {
  it('reports no reset for a first-ever visit with nothing saved', () => {
    localStorage.removeItem(STORAGE_KEY);
    const loaded = loadStoredPreferences();
    expect(loaded.wasReset).toBe(false);
    expect(loaded.prefs).toEqual({ reducedMotionOverride: false, inspectionEnabled: true });
  });

  it('reports no reset when valid saved preferences load successfully', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 1, reducedMotionOverride: true, inspectionEnabled: false }),
    );
    const loaded = loadStoredPreferences();
    expect(loaded.wasReset).toBe(false);
    expect(loaded.prefs).toEqual({ reducedMotionOverride: true, inspectionEnabled: false });
  });

  it('reports a reset and falls back to defaults for malformed JSON text', () => {
    localStorage.setItem(STORAGE_KEY, '{ not valid json');
    const loaded = loadStoredPreferences();
    expect(loaded.wasReset).toBe(true);
    expect(loaded.prefs).toEqual({ reducedMotionOverride: false, inspectionEnabled: true });
  });

  it('reports a reset and falls back to defaults for schema-invalid content', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 999, nonsense: true }));
    const loaded = loadStoredPreferences();
    expect(loaded.wasReset).toBe(true);
    expect(loaded.prefs).toEqual({ reducedMotionOverride: false, inspectionEnabled: true });
  });
});

import { describe, expect, it, beforeEach } from 'vitest';
import { useSettingsStore } from './settingsStore';

beforeEach(() => {
  useSettingsStore.setState({ reducedMotionOverride: false, systemReducedMotion: false });
});

describe('useSettingsStore', () => {
  it('toggleReducedMotion flips the in-app override', () => {
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(false);
    useSettingsStore.getState().toggleReducedMotion();
    expect(useSettingsStore.getState().reducedMotionOverride).toBe(true);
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
});

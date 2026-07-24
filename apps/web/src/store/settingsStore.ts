import { create } from 'zustand';
import { z } from 'zod';

function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const STORAGE_KEY = 'cube.preferences';
const PREFERENCES_SCHEMA_VERSION = 1 as const;

const PreferencesSchema = z.object({
  schemaVersion: z.literal(PREFERENCES_SCHEMA_VERSION),
  reducedMotionOverride: z.boolean(),
  // ARCHITECTURE.md §8: 15s WCA-style inspection is "optional per setting".
  inspectionEnabled: z.boolean(),
});
type PreferencesDoc = z.infer<typeof PreferencesSchema>;
type Preferences = Omit<PreferencesDoc, 'schemaVersion'>;

function defaultPreferences(): Preferences {
  return { reducedMotionOverride: false, inspectionEnabled: true };
}

function hasLocalStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

interface LoadedPreferences {
  readonly prefs: Preferences;
  /** True only when something was saved but couldn't be used — mirrors input/keybindStore.ts's storageWasReset pattern. */
  readonly wasReset: boolean;
}

/** Exported for direct testing — the live store is a singleton created once at module load, so corruption scenarios can't be exercised by reseeding localStorage after the fact (mirrors input/keybindStore.ts's loadStoredBindings). */
export function loadStoredPreferences(): LoadedPreferences {
  if (!hasLocalStorage()) return { prefs: defaultPreferences(), wasReset: false };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return { prefs: defaultPreferences(), wasReset: false };
  try {
    const parsed = PreferencesSchema.parse(JSON.parse(raw));
    return {
      prefs: {
        reducedMotionOverride: parsed.reducedMotionOverride,
        inspectionEnabled: parsed.inspectionEnabled,
      },
      wasReset: false,
    };
  } catch {
    return { prefs: defaultPreferences(), wasReset: true };
  }
}

function persistPreferences(prefs: Preferences): void {
  if (!hasLocalStorage()) return;
  const doc: PreferencesDoc = { schemaVersion: PREFERENCES_SCHEMA_VERSION, ...prefs };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
}

interface SettingsState {
  readonly reducedMotionOverride: boolean;
  readonly systemReducedMotion: boolean;
  readonly inputSuppressed: boolean;
  readonly inspectionEnabled: boolean;
  /** True after loading saved preferences failed and defaults were substituted — cleared by `dismissStorageNotice`. */
  readonly storageWasReset: boolean;
  toggleReducedMotion: () => void;
  setSystemReducedMotion: (value: boolean) => void;
  setInputSuppressed: (value: boolean) => void;
  toggleInspectionEnabled: () => void;
  dismissStorageNotice: () => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => {
  const loaded = loadStoredPreferences();
  return {
    reducedMotionOverride: loaded.prefs.reducedMotionOverride,
    systemReducedMotion: systemPrefersReducedMotion(),
    // Global suppression hook for move-dispatching input (keyboard/touch/
    // gamepad): the Phase 4 timer sets this while inspecting/armed so the
    // cube can't be touched before TIMER_STARTED (ARCHITECTURE.md §4.1
    // requires no MOVE event before TIMER_STARTED). Deliberately not
    // persisted — it's live runtime state, not a preference.
    inputSuppressed: false,
    inspectionEnabled: loaded.prefs.inspectionEnabled,
    storageWasReset: loaded.wasReset,

    toggleReducedMotion: () => {
      const next = !get().reducedMotionOverride;
      persistPreferences({
        reducedMotionOverride: next,
        inspectionEnabled: get().inspectionEnabled,
      });
      set({ reducedMotionOverride: next });
    },
    setSystemReducedMotion: (value) => set({ systemReducedMotion: value }),
    setInputSuppressed: (value) => set({ inputSuppressed: value }),
    toggleInspectionEnabled: () => {
      const next = !get().inspectionEnabled;
      persistPreferences({
        reducedMotionOverride: get().reducedMotionOverride,
        inspectionEnabled: next,
      });
      set({ inspectionEnabled: next });
    },
    dismissStorageNotice: () => set({ storageWasReset: false }),
  };
});

/** Effective reduced-motion state: OS setting OR the in-app override. */
export function useReducedMotion(): boolean {
  return useSettingsStore((s) => s.reducedMotionOverride || s.systemReducedMotion);
}

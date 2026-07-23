import { create } from 'zustand';

function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface SettingsState {
  readonly reducedMotionOverride: boolean;
  readonly systemReducedMotion: boolean;
  toggleReducedMotion: () => void;
  setSystemReducedMotion: (value: boolean) => void;
}

// Phase 2 scope only: an in-memory, non-persisted toggle plus the OS-level
// media query. Persisting this alongside other preferences is Phase 4/6
// work (ARCHITECTURE.md §6) — out of scope here.
export const useSettingsStore = create<SettingsState>((set) => ({
  reducedMotionOverride: false,
  systemReducedMotion: systemPrefersReducedMotion(),
  toggleReducedMotion: () => set((s) => ({ reducedMotionOverride: !s.reducedMotionOverride })),
  setSystemReducedMotion: (value) => set({ systemReducedMotion: value }),
}));

/** Effective reduced-motion state: OS setting OR the in-app override. */
export function useReducedMotion(): boolean {
  return useSettingsStore((s) => s.reducedMotionOverride || s.systemReducedMotion);
}

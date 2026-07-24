import { isSolved } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';

/**
 * Visually-hidden live region announcing solved state to assistive tech
 * (VISION.md §2 accessibility-first requirement) — the first concrete
 * accessibility affordance beyond the visual scene. It's also the
 * concrete, DOM-observable signal the Playwright smoke suite (ROADMAP.md
 * Phase 3: "cube reports solved") asserts on, via `data-testid`.
 */
export function SolvedAnnouncer() {
  const solved = useCubeStore((s) => isSolved(s.cubeState));
  return (
    <div role="status" aria-live="polite" data-testid="cube-status" className="sr-only">
      {solved ? 'Cube solved' : ''}
    </div>
  );
}

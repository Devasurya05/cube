import { keyLabel } from '../input/KeybindEditor';
import { useKeybindStore } from '../input/keybindStore';
import { MODIFIER_BUTTON } from '../input/gamepadBindings';
import './ControlsReference.css';

interface FaceCell {
  readonly face: 'U' | 'D' | 'L' | 'F' | 'R' | 'B';
  readonly gridArea: string;
}

// Standard unfolded-cube "net" (cross layout), viewed with F at the
// visual center — the same relative arrangement a solver already reads
// stickers in, so the diagram doesn't require learning a new convention.
const FACE_CELLS: readonly FaceCell[] = [
  { face: 'U', gridArea: 'u' },
  { face: 'L', gridArea: 'l' },
  { face: 'F', gridArea: 'f' },
  { face: 'R', gridArea: 'r' },
  { face: 'B', gridArea: 'b' },
  { face: 'D', gridArea: 'd' },
];

/**
 * Foundation Completion Pass — controls discoverability (per-session audit
 * finding: "no visual relationship between a key/button and the physical
 * cube face it turns"). A small, static cube-net diagram showing which
 * currently-bound key turns each of the 6 main faces, plus a compact
 * text legend for touch/mouse and gamepad — deliberately *not* a
 * tutorial: no steps, no walkthrough, nothing to dismiss-and-forget. Reads
 * live from `useKeybindStore` so a rebound key is reflected immediately,
 * the same live-binding source `KeybindEditor.tsx` uses.
 *
 * Deliberately shows only the 6 faces' *plain* turns — the mapping a
 * newcomer actually needs to internalize first ("which key turns which
 * face"). Prime/double/slice/rotation keys are one click away in the full
 * `KeybindEditor` (already grouped into sections since Session 11); this
 * diagram intentionally doesn't duplicate that 36-row list, matching the
 * brief's "glance at, not dig through" goal.
 */
export function ControlsReference() {
  const bindings = useKeybindStore((s) => s.bindings);

  return (
    <div className="controls-reference" aria-label="Controls reference">
      <div className="controls-reference__net">
        {FACE_CELLS.map(({ face, gridArea }) => (
          <div
            key={face}
            className="controls-reference__cell"
            style={{ gridArea }}
            aria-label={`${face} face: key ${keyLabel(bindings[face] ?? '')}`}
          >
            <span className="controls-reference__key">{keyLabel(bindings[face] ?? '')}</span>
            <span className="controls-reference__face">{face}</span>
          </div>
        ))}
      </div>
      <p className="controls-reference__hint">
        Prime (&rsquo;), double (2), slice (M E S), and rotation (x y z) keys are in the full list
        below.
      </p>
      <ul className="controls-reference__legend">
        <li>Drag any sticker to turn its layer — release to commit, or let go early to cancel.</li>
        <li>Two fingers (or drag the background) orbits the camera instead of turning.</li>
        <li>
          Gamepad: hold button&nbsp;{MODIFIER_BUTTON}&nbsp;(back/select) with Start, L-stick, or
          R-stick for the prime slice moves (M&rsquo; E&rsquo; S&rsquo;) — every other button is
          unaffected by it.
        </li>
      </ul>
    </div>
  );
}

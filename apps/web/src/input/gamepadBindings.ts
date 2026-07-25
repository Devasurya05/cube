import type { MoveId } from './moveIds';

/**
 * Default gamepad button-to-move bindings (ARCHITECTURE.md §7 / D-015):
 * buttons/d-pad only, indices per the Gamepad API's "standard" mapping
 * (https://w3c.github.io/gamepad/#remapping). Only the 6 main faces'
 * plain and prime turns, plus all 3 slice-move axes' plain and prime
 * turns, are bound by default — unlike the keyboard default (which must
 * reach all 36 moves), there's no requirement for gamepad to cover
 * doubles or whole-cube rotations, and a standard pad's ~17 buttons can't
 * comfortably cover all 36 anyway. No analog-stick camera control, no
 * haptics, no per-controller profiles (D-015).
 *
 * Bumpers/triggers (quick, trigger-like presses) get the more
 * frequently-alternated R/L pair; face buttons get U/D; the d-pad gets
 * F/B. This mapping is a plain data table, not a UI-editable one — Phase
 * 3 doesn't require a gamepad rebind editor, only that the defaults work.
 *
 * Slice moves (M E S, docs/DECISIONS.md D-019) use a Shift-like modifier
 * layer: button 8 (back/select) is `MODIFIER_BUTTON` — held, never
 * pressed alone, and never dispatches a move by itself. The other 3
 * remaining reliable spare buttons (start, left-stick-click,
 * right-stick-click — button 16/Home is deliberately avoided, several
 * browsers/OSes intercept it before it reaches the page) each carry a
 * plain move when pressed alone and that axis's prime when pressed while
 * the modifier is held. This gives all 6 slice-move variants a genuine
 * default binding out of the box, using the same 4 buttons a flat
 * (non-modifier) mapping could only stretch to cover 4 of 6 with.
 *
 * **Verification status (Foundation Completion Pass, Session 12):** the
 * modifier layer above is thoroughly unit-tested against mocked `Gamepad`
 * objects (`useGamepadInput.test.ts`) but has never been exercised against
 * real or emulated controller hardware — confirmed again this session:
 * `navigator.getGamepads` exists in this environment's Browser pane, but
 * `navigator.getGamepads()` returns an empty array (no device connected),
 * and the Gamepad API has no page-level way to synthesize a `Gamepad`
 * entry (the array is populated exclusively by the browser from real
 * connected hardware) — the same class of environment limitation this
 * project has hit before for touch-swipe visual verification and frame
 * timing, not a new gap this session introduced. Three specific
 * assumptions remain genuinely unverified as a result, and should not be
 * treated as confirmed until checked against real hardware:
 * 1. **Held-button timing across real polling intervals.** `useGamepadInput.ts`
 *    polls once per `requestAnimationFrame` and diffs against the previous
 *    poll's button-pressed set to detect a low→high transition. This is the
 *    spec-correct way to use a poll-only API, but a press-and-release that
 *    both happen inside a single ~16ms frame window (faster than the
 *    display's refresh rate) could be missed entirely — inherent to any
 *    polling-based edge detector, not fixable without an event-based API
 *    the Gamepad spec doesn't offer, but its real-world frequency on actual
 *    hardware is unmeasured here.
 * 2. **Simultaneous-press detection.** `modifierHeld` is read once per pad
 *    per frame, before iterating buttons, specifically so every button
 *    processed that frame sees a consistent modifier state — correct by a
 *    reading of the spec (one `Gamepad` snapshot per frame), but real
 *    controllers/OS drivers/browser backends are known to have polling-rate
 *    and debouncing quirks the spec doesn't fully constrain, and none of
 *    that has been checked against an actual device.
 * 3. **Whether `MODIFIER_BUTTON = 8` is reliably "back/select" across
 *    common controller brands.** Button 8 is "Back" under the Gamepad
 *    API's "standard" mapping
 *    (https://w3c.github.io/gamepad/#remapping), which most modern
 *    controllers recognized by the browser as "standard" (Xbox, DualShock/
 *    DualSense via a browser's standard translation, Switch Pro in
 *    standard mode, generic XInput pads) should satisfy — but a controller
 *    the browser doesn't recognize as "standard" can report entirely
 *    different button indices, and that hasn't been checked against any
 *    real device or browser/OS combination.
 */
export const MODIFIER_BUTTON = 8; // back/select

export interface GamepadButtonBinding {
  readonly unmodified: MoveId;
  /** Dispatched instead of `unmodified` while MODIFIER_BUTTON is held. */
  readonly modified?: MoveId;
}

export const DEFAULT_GAMEPAD_BINDINGS: ReadonlyMap<number, GamepadButtonBinding> = new Map([
  [4, { unmodified: 'L' }], // left bumper
  [5, { unmodified: 'R' }], // right bumper
  [6, { unmodified: "L'" }], // left trigger
  [7, { unmodified: "R'" }], // right trigger
  [0, { unmodified: "D'" }], // bottom face button
  [1, { unmodified: 'D' }], // right face button
  [2, { unmodified: "U'" }], // left face button
  [3, { unmodified: 'U' }], // top face button
  [12, { unmodified: 'F' }], // d-pad up
  [13, { unmodified: "F'" }], // d-pad down
  [14, { unmodified: 'B' }], // d-pad left
  [15, { unmodified: "B'" }], // d-pad right
  [9, { unmodified: 'M', modified: "M'" }], // start
  [10, { unmodified: 'E', modified: "E'" }], // left stick click
  [11, { unmodified: 'S', modified: "S'" }], // right stick click
]);

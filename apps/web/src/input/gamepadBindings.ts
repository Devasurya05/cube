import type { MoveId } from './moveIds';

/**
 * Default gamepad button-to-move bindings (ARCHITECTURE.md §7 / D-015):
 * buttons/d-pad only, indices per the Gamepad API's "standard" mapping
 * (https://w3c.github.io/gamepad/#remapping). Only the 6 main faces'
 * plain and prime turns are bound by default — unlike the keyboard
 * default (which must reach all 27 moves), there's no requirement for
 * gamepad to cover doubles or whole-cube rotations, and a standard pad's
 * ~17 buttons can't comfortably cover all 27 anyway. No analog-stick
 * camera control, no haptics, no per-controller profiles (D-015).
 *
 * Bumpers/triggers (quick, trigger-like presses) get the more
 * frequently-alternated R/L pair; face buttons get U/D; the d-pad gets
 * F/B. This mapping is a plain data table, not a UI-editable one — Phase
 * 3 doesn't require a gamepad rebind editor, only that the defaults work.
 */
export const DEFAULT_GAMEPAD_BINDINGS: Readonly<Partial<Record<MoveId, number>>> = {
  L: 4, // left bumper
  R: 5, // right bumper
  "L'": 6, // left trigger
  "R'": 7, // right trigger
  "D'": 0, // bottom face button
  D: 1, // right face button
  "U'": 2, // left face button
  U: 3, // top face button
  F: 12, // d-pad up
  "F'": 13, // d-pad down
  B: 14, // d-pad left
  "B'": 15, // d-pad right
};

export const BUTTON_TO_MOVE_ID: ReadonlyMap<number, MoveId> = new Map(
  Object.entries(DEFAULT_GAMEPAD_BINDINGS).map(([id, buttonIndex]) => [buttonIndex as number, id]),
);

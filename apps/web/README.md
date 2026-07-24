# apps/web

React 18 + Vite SPA — rendering, UI, input, timer, persistence, sync. See
`ARCHITECTURE.md` for the binding rules; this file covers only what a
future maintainer needs to orient in `src/` that isn't already there.

## Rendering architecture (Phase 2)

`ARCHITECTURE.md` §5's one-way data flow, concretely:

- `store/cubeStore.ts` — the only place that calls `cube-engine`'s
  `applyMove`/`applyAlg`/`generateScramble`. Each dispatched move appends a
  `MoveLogEntry` (`{ move, before, after }`) to `moveLog`; the renderer
  never recomputes engine transitions itself.
- `scene/useTurnAnimation.ts` — consumes `moveLog` and decides what the
  scene should currently show: `displayState` (lags the store while a turn
  animates) and `activeLayer` (non-null while a turn is in flight). The
  continuously-changing rotation angle is written to a plain ref
  (`angleRef`), not React state, so a 60fps turn doesn't force a React
  re-render every frame — only turn-start/turn-end do.
- `scene/cubeGeometry.ts` — derives the 26 rendered cubies **from
  `serialize()`'s facelet string**, not from `cp/co/ep/eo/cc` directly.
  This ties rendering correctness to the same exhaustively-tested function
  Phase 1 already proved correct (including the corner-chirality edge case
  the property tests caught), instead of re-deriving orientation math a
  second time in the render layer.
- `scene/Cube.tsx` — imperatively mutates each cubie's wrapping `<group>`
  position/rotation directly in `useFrame` (never via React state) for the
  smooth part of a turn; the per-cubie React tree itself is stable (keyed
  by fixed slot position, which never changes identity across a session,
  so cubies are never remounted).
- `scene/purity.test.ts` + the `no-restricted-imports` ESLint rule in the
  root `eslint.config.js` both enforce that `src/scene/**` (excluding its
  own test files) never calls `applyMove`/`applyAlg` or any store mutator.

## Theming

`theme/types.ts` defines `CubeTheme`; `theme/themes.ts` exports the three
required looks (`default`, `colorblind-safe` using the Okabe-Ito palette,
`high-contrast` — matte, pure-black body, maximally separated hues).
`theme/ThemeContext.tsx` is the one place this app uses React Context for
state, per `ARCHITECTURE.md` §1's explicit theming exception.

## Input system (Phase 3)

`ARCHITECTURE.md` §7's input rules, concretely — `input/` owns every move
source; nothing under `scene/` ever calls `dispatchMove` itself (matching
§5's "renderer is a pure observer," extended here to _all_ input, not just
the animation layer already covered in Phase 2).

- `input/moveIds.ts` — enumerates the 27 moves of the v1 grammar (18 face
  turns + 9 rotations) and converts between a `Move` and its notation
  string (`"U"`, `"U'"`, `"U2"`, …), used as the map key everywhere else.
- `input/keymap.ts` — the default keyboard layout, a Zod schema for the
  persisted/exported shape, and `isValidKeyToken` (single printable
  character, or one of the four arrow keys — no modifier combinations,
  per §7).
- `input/keybindStore.ts` — a Zustand store holding the live key→move
  bindings, versioned in `localStorage` (`schemaVersion`, Zod-validated on
  read). If something was saved but fails to parse/validate (corrupted or
  from an incompatible schema version), it falls back to defaults rather
  than crashing _and_ sets `storageWasReset: true`, which `SettingsPanel`
  surfaces as a small dismissible notice — silently reverting a user's
  customized keybinds with no explanation would be a confusing surprise. A
  first-ever visit with nothing saved yet does **not** set this flag.
  `rebind()` only ever applies a change once it's already conflict-free —
  there is no code path that can persist two moves sharing one key.
- `input/useKeyboardInput.ts` — the keydown listener. Ignores OS key-repeat
  (a held key turns the face once, not repeatedly), is suppressed while a
  text input/textarea/select/contenteditable is focused, and checks
  `settingsStore.inputSuppressed` — the hook Phase 4's timer will set
  during inspection/armed states (ROADMAP.md Phase 3 failure trigger).
- `input/KeybindEditor.tsx` — lists all 27 moves; clicking one enters a
  "press a key" capture mode. A conflicting key is rejected inline, naming
  the move that already owns it, and the binding is left unchanged.
  Export downloads the current keymap as JSON; Import re-validates a
  selected file with the same Zod schema and applies it atomically (a
  corrupt or invalid file changes nothing and shows an error).
- `input/resolveSwipe.ts` — **pure** touch/mouse sticker-swipe resolution,
  fully unit-tested (`resolveSwipe.test.ts` exhaustively checks all
  6 faces × 9 stickers × 4 candidate swipe directions). Given which
  physical face was touched, the touched cubie's lattice position, and a
  swipe direction (one of that face's own row/column axes), it returns the
  single v1-grammar move whose animation would visually follow the swipe
  — or `null` when the touched piece can't move that way at all (a
  middle-layer sticker, or a piece already at the lattice extreme in the
  swiped direction — see the module's doc comment for why plain/prime
  turns are _not_ simply opposites of each other and both must be
  compared). `scene/useStickerSwipeGesture.ts` is the thin, R3F-dependent
  wrapper: it needs `useThree()` for the camera (to project the touched
  face's candidate directions into screen space) so it has to live in
  `scene/` to be mounted inside `<Canvas>`, but it never calls
  `dispatchMove` — it only invokes an `onMove` callback prop supplied from
  outside `scene/` (`App.tsx`, via `CubeScene`'s `onStickerMove` prop),
  keeping the "renderer never mutates store state" rule intact even
  though this one file needs raycasting/camera access. Gestures are keyed
  by the `pointerId` that started them (`tryStartGesture`/`recordGestureMove`/
  `endGestureTracking`, unit-tested independently of `useThree()`): a
  second concurrent touch is ignored outright rather than replacing or
  merging into the first, so it can never corrupt an in-progress gesture —
  Phase 3 doesn't support simultaneous gestures, but storage is already
  keyed per-pointer specifically so a later phase adding real multi-touch
  only needs to relax the single admission check, not redesign the
  tracking mechanism. On a sticker pointerdown, `OrbitControls.enabled` is
  set to `false` **imperatively through a ref**, not via React state.
  This is provably safe regardless of native-listener registration order
  between this handler and OrbitControls' own pointerdown listener
  (verified by reading the installed `three-stdlib` OrbitControls source):
  OrbitControls only ever mutates the camera from its `pointermove`
  handler (gated on `this.enabled`), never from `pointerdown` (which only
  records a start reference point) — so by the time any `pointermove` can
  fire, this handler's synchronous `enabled = false` write (completed
  within the same `pointerdown` dispatch) has already taken effect.
- `input/gamepadBindings.ts` + `input/useGamepadInput.ts` — a default
  buttons-only mapping (bumpers/triggers → L/R plain+prime, face buttons →
  U/D plain+prime, d-pad → F/B plain+prime; no analog stick, no haptics,
  no per-controller profiles, per D-015) and a `requestAnimationFrame`
  poll that only runs while at least one gamepad is actually connected —
  the Gamepad API has no button-press event, so polling is unavoidable
  once something is connected, but ROADMAP.md Phase 3 requires zero
  per-frame cost when nothing is.

### Default keymap

Each of the 9 move bases (`U D L R F B x y z`) occupies one keyboard
column; plain/prime/double read top-to-bottom within that column (e.g.
`U`/`J`/`M`). `R` and `F` sit in the same physical column (`R` above `F`
above `V`), so their prime/double keys are substituted with the nearest
free keys instead. The result uses every letter A–Z except `V`, plus `.`
and `;`:

| Base | plain | prime | double |     | Base | plain | prime | double |
| ---- | ----- | ----- | ------ | --- | ---- | ----- | ----- | ------ |
| U    | `u`   | `j`   | `m`    |     | F    | `f`   | `k`   | `;`    |
| D    | `d`   | `e`   | `c`    |     | B    | `b`   | `g`   | `t`    |
| L    | `l`   | `o`   | `.`    |     | x    | `x`   | `s`   | `w`    |
| R    | `r`   | `i`   | `p`    |     | y    | `y`   | `h`   | `n`    |
|      |       |       |        |     | z    | `z`   | `a`   | `q`    |

Fully remappable via the keybind editor; this is only the shipped default.

## Settings panel

`settings/SettingsPanel.tsx` replaces the temporary Phase 2 dev panel:
Scramble/Reset, reduced-motion toggle, theme selector, and a collapsible
`KeybindEditor`. Real cube input is now keyboard/touch/gamepad (all wired
in `App.tsx`) — this panel is session controls and preferences, not
per-move buttons.

## Accessibility status

`status/SolvedAnnouncer.tsx` is a visually-hidden (`.sr-only`, `App.css`)
`role="status"`/`aria-live="polite"` region announcing "Cube solved"
whenever `isSolved(cubeState)` is true — the first concrete accessibility
affordance beyond the visual scene (VISION.md §2), and also the
DOM-observable signal (`data-testid="cube-status"`) the Playwright smoke
suite asserts on.

## E2E (Playwright, Phase 3)

`playwright.config.ts` runs Vite's dev server directly on a dedicated port
(5183, `--strictPort`) rather than through a nested `pnpm` invocation —
see `docs/SESSION_HANDOFF.md` §4 for why nested `pnpm` calls fail in this
project's local shim. `e2e/smoke.spec.ts` is the ROADMAP.md Phase 3
requirement: load the app, apply a known algorithm (`R U R' U'`) via
simulated keydown events through the real default keymap, confirm the
cube is no longer reported solved, apply the computed inverse the same
way, and confirm it's solved again. Run with `pnpm test:e2e` (a separate
`e2e` job in CI, not a step in the main `ci` job, so its browser-binary
install doesn't slow down every push).

Note `e2e/**/*.spec.ts` is deliberately excluded from Vitest's own test
discovery (`vite.config.ts`) — Vitest's default file glob would otherwise
also try (and fail) to run Playwright's spec files as Vitest tests.

## Testing notes

- `scene/sceneAssertion.test.tsx` uses `@react-three/test-renderer`
  (headless — no real WebGL/browser needed) to mount the actual `<Cube>`
  component and assert the rendered scene graph matches `serialize()`
  output, for every single move plus 20 randomized scrambles. One quirk
  worth knowing: `renderer.advanceFrames()` invokes `useFrame` callbacks
  outside of any `act()` boundary of its own, so a React state update made
  _inside_ a `useFrame` callback (as `useTurnAnimation` does) won't flush
  to a re-render unless the `advanceFrames` call itself is wrapped in
  `act()` too — see the `advance()` helper at the top of that file. A real
  browser's `requestAnimationFrame` loop doesn't have this issue; it's
  purely a synthetic-renderer testing detail.
- **RTL auto-cleanup is not wired up** (this project deliberately doesn't
  set Vitest's `test.globals: true`, so RTL's automatic per-test
  `afterEach(cleanup)` never registers — it only self-installs when it
  detects global `describe`/`it`/`afterEach`). Any test file that calls
  `render()` more than once needs its own `afterEach(() => cleanup())`
  (see `KeybindEditor.test.tsx`, `SettingsPanel.test.tsx`,
  `SolvedAnnouncer.test.tsx`) — otherwise later tests' `screen` queries
  silently match elements left over from earlier, un-unmounted renders.
  The same applies to `renderHook`: `useKeyboardInput.test.ts` and
  `useGamepadInput.test.ts` track and call `unmount()` themselves for the
  same reason (a leaked `window.addEventListener('keydown', …)` would
  otherwise fire multiple times per simulated keypress in later tests).
- Directly mutating a Zustand store from test code (`useXStore.getState().foo()`)
  while a subscribed component is mounted needs its own `act()` wrapper —
  React doesn't know to flush the resulting re-render otherwise, which
  surfaces as an "not wrapped in act(...)" console warning (or, worse, an
  assertion that reads pre-update DOM). `SettingsPanel.test.tsx` and
  `SolvedAnnouncer.test.tsx` both do this.
- Coverage (`vite.config.ts`) is scoped to non-component logic per
  `ARCHITECTURE.md` §10's 80%-lines floor: `main.tsx` (bootstrap),
  `theme/types.ts` (no executable lines), and two files needing a real
  WebGL/Canvas context jsdom doesn't provide — `scene/CubeScene.tsx` and
  `scene/useStickerSwipeGesture.ts` (needs a real `useThree()` camera) —
  are excluded from the enforced threshold, verified manually via the dev
  server instead. The actual swipe-resolution math the latter calls into
  (`resolveSwipe.ts`) is pure and fully unit-tested independently.

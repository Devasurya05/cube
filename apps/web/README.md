# apps/web

React 18 + Vite SPA — rendering, UI, input, timer, persistence, sync. See
`ARCHITECTURE.md` for the binding rules; this file covers only what a
future maintainer needs to orient in `src/` that isn't already there.

## Timer, sessions & persistence (Phase 4)

`ARCHITECTURE.md` §8 (timer), §4 (event sourcing), §6 (persistence),
concretely:

- `timer/timerPhase.ts` — **pure** phase reducer (`idle → inspecting →
armed → running → stopped`), exhaustively unit-tested over every
  `(phase, action)` pair. Knows nothing about `SolveAttempt`, events, or
  time — it only knows phase transitions.
- `timer/inspectionPenalty.ts` — **pure**: 15s inspection, `>15s` is `+2`,
  `>17s` is `DNF` (WCA regulation 4b's "exceeds", not "reaches").
- `timer/timerStore.ts` — orchestrates the phase reducer against a real
  clock (`performance.now()`) and builds the current attempt's append-only
  `AnyAttemptEvent[]` log (ATTEMPT_CREATED → optional INSPECTION_STARTED →
  TIMER_STARTED → MOVE\* → TIMER_STOPPED, with an inspection-overrun
  PENALTY_APPLIED inserted at TIMER_STARTED when applicable). The event log
  itself is deliberately **not** reactive Zustand state — nothing needs to
  observe it live — so it's kept in module-private variables and exposed
  read-only via `getCurrentAttemptEvents()`/`getElapsedT()` for the UI and
  tests. Subscribes to `cubeStore`'s `moveLog` only while `running`, turning
  each newly-dispatched move into a `MOVE` event; a manual "did the cube end
  up solved" penalty (not an event) is derived at `stopTimer()` time from
  `isSolved(cubeStore.cubeState)`, since the closed `PENALTY_APPLIED` reason
  enum (`'inspection-overrun' | 'manual'`) has no slot for "didn't finish."
  Persists an `'in-progress'` checkpoint to IndexedDB at `TIMER_STARTED`
  (not on every move — see `timer/attemptRecovery.ts`) and the finalized,
  `validateAttempt`-checked record at `stopTimer()`.
- `timer/useTimerKeys.ts` — the timer's own always-on keyboard listener,
  independent of `input/useKeyboardInput.ts` and **not** gated by
  `settingsStore.inputSuppressed` (that flag suppresses cube _moves_; this
  hook's own keys must keep working exactly while moves are suppressed).
  Holding Space ≥300ms arms; releasing starts. While running, Space, Enter,
  or Escape stop it — **a bound move key never stops the timer, and Space
  can never be bound to a move** (`input/keymap.ts`'s `isValidKeyToken`
  excludes it) — this is a deliberate resolution of an apparent tension
  between ARCHITECTURE.md §7 (moves fire on their bound keys, always) and
  §8's "any key stops": the owner's call was "move keys always perform
  moves; dedicated timer-control keys (Space/Enter/Escape) stop the timer."
- `timer/timerDisplay.ts` — **pure** display math (countdown/elapsed
  derivation from the event log's `t` values, centisecond formatting, the
  screen-reader result announcement text) so `timer/Timer.tsx` stays a thin
  render, ticked via `requestAnimationFrame` while inspecting/armed/running.
- `timer/attemptRecovery.ts` — on app start (`App.tsx`'s mount effect, run
  _before_ `sessionStore.initialize()` so a just-recovered attempt is
  present in the initial results load), any attempt still `'in-progress'`
  in IndexedDB means the app closed or reloaded mid-solve; it's finalized
  as `ATTEMPT_ABORTED` by _appending_ that event (never rewriting the
  existing ones) rather than left dangling or shown as a phantom result.
- `stats/stats.ts` — **pure** WCA statistics: `computeSingle`, `computeMean`
  (a plain average with no drops — used for both a rolling "mean of N" and,
  called with the whole session, VISION.md's "session mean"),
  `computeAverage` (Ao5/Ao12: drop best+worst of the most recent N, DNF
  always sorts as worst, 2+ DNFs in the window makes the average itself
  DNF), and personal-best variants of both. Penalties are applied inside
  these functions (`+2` adds 2000ms, `DNF` has no numeric value) — callers
  pass raw `{ timeMs, penalty }`.
- `persistence/db.ts` — the `idb` wrapper: `sessions` and `attempts`
  object stores, versioned (`db.test.ts` proves the v1→v2 upgrade —
  adding the `by-createdAt` index — preserves existing data, using
  `fake-indexeddb` to build a real v1 database by hand and then opening it
  with the real, current `openCubeDB()`). `attempts` is indexed by both
  `sessionId` (per-session queries) and `createdAt` (chronological). A
  `StoredAttempt` wraps a `SolveAttempt`'s `events` with apps/web-owned
  metadata (`sessionId`, `status`, cached `timeMs`/`penalty`/`resultMs`) —
  cached specifically so stats never need to re-replay every event log on
  every render.
- `sessions/sessionStore.ts` — session create/switch/archive, backed by
  `persistence/`; `results` (the current session's completed/aborted
  attempts, chronological) is the direct input to `stats/stats.ts`.
  `recordResult()` is called by `timerStore` right after a successful
  persist, so the UI updates without a full IndexedDB re-read.
  `localStorage['cube.lastSessionId']` remembers which session to resume.
- `sessions/SessionPanel.tsx` — session switcher/create/archive plus the
  live stats grid and a recent-results list (aborted attempts shown, not
  hidden — "never a phantom result" cuts both ways: don't fabricate one,
  but don't silently erase evidence one was interrupted either). Session
  controls and `settings/SettingsPanel.tsx`'s free-play Scramble/Reset
  buttons are both disabled while `timerStore.phase` is mid-attempt
  (`!== 'idle' && !== 'stopped'`) — either would corrupt the in-progress
  `SolveAttempt`.
- Preferences (`store/settingsStore.ts`: reduced-motion, the 15s-inspection
  toggle) are now persisted to `localStorage` — Zod-validated,
  versioned, with the same "fall back to defaults + a dismissible notice"
  pattern `input/keybindStore.ts` established in Phase 3.
- **PWA** (`vite.config.ts`'s `VitePWA(...)`): `registerType: 'autoUpdate'`
  precaches the app shell for offline repeat visits; `devOptions.enabled`
  also registers a (simplified) service worker under `vite dev` so
  `e2e/offline.spec.ts` can test SW _registration_ without a production
  build — see that file's own comment for why a genuine "reload while
  offline" proof was instead done manually against `vite preview`
  (dev-mode serves many unbundled module files on demand, not a finite
  precache-able `dist/`, so it isn't a faithful signal for that specific
  property). `public/icon-192.png`/`icon-512.png` are flat-generated
  (a 3×3 grid, axis-aligned rects only) rather than hand-drawn or sourced.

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

## E2E (Playwright, Phases 3–4)

`playwright.config.ts` runs Vite's dev server directly on a dedicated port
(5183, `--strictPort`) rather than through a nested `pnpm` invocation —
see `docs/SESSION_HANDOFF.md` §4 for why nested `pnpm` calls fail in this
project's local shim. Run with `pnpm test:e2e` (a separate `e2e` job in
CI, not a step in the main `ci` job, so its browser-binary install doesn't
slow down every push).

- `e2e/smoke.spec.ts` — ROADMAP.md Phase 3: load the app, apply a known
  algorithm (`R U R' U'`) via simulated keydown events through the real
  default keymap, confirm the cube is no longer reported solved, apply the
  computed inverse the same way, and confirm it's solved again.
- `e2e/timer.spec.ts` — ROADMAP.md Phase 4: real `page.keyboard.down`/`up`
  with real elapsed time (not a mocked clock — `timer/timerStore.test.ts`
  already covers the pure logic) proving the 300ms arm threshold and that
  Space/Enter/Escape all stop a running solve while a bound move key never
  does. Uses polling assertions (`expect(...).toHaveText(...)`) rather than
  flat `waitForTimeout` durations wherever a phase transition is being
  waited on, since the underlying `setTimeout(…, 300)` fires "no earlier
  than" 300ms and can legitimately land later under load — a flat wait
  raced against exactly that and was genuinely flaky before this fix.
- `e2e/offline.spec.ts` — ROADMAP.md Phase 4: a full scramble → inspect →
  solve → time recorded → stats update flow with `context.setOffline(true)`
  for the whole thing, then back online to reload and confirm the result
  survived in real IndexedDB (not fake-indexeddb, and not just in-memory
  store state). Reads the actual (randomly-seeded) scramble text off the
  page and solves it for real via its inverse, the same technique as
  `smoke.spec.ts`. See the file's own comment for why it goes back online
  before reloading rather than reloading while still offline — that
  specific "does a repeat visit render with no network" property was
  verified separately, by hand, against a production `vite preview` build
  (`vite dev`'s service worker exists to prove registration/precache
  _wiring_, not to replicate a `generateSW` production build's full
  offline-reload behavior).
- `fullyParallel: false` / `workers: 1`: every spec here drives a real
  WebGL/R3F scene: running several concurrently starves them of CPU/GPU
  and produces real, load-induced flakiness (observed directly during
  Phase 4 development — the app failing to render at all within a test's
  timeout under 4-way parallelism, not a logic bug). The whole suite still
  finishes in under a minute serially.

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
- **RTL auto-cleanup** doesn't self-register (this project deliberately
  doesn't set Vitest's `test.globals: true`, which is what RTL's automatic
  per-test `afterEach(cleanup)` normally detects to self-install) — fixed
  once, centrally, in `vitest.setup.ts`'s own `afterEach(() => cleanup())`,
  which runs for every test file and covers `renderHook` too (`cleanup()`
  unmounts through the same internal registry `renderHook` uses). Test
  files don't need their own `afterEach(cleanup)` or manual
  `renderHook`-unmount tracking (Phase 3 originally had both duplicated
  across several files; centralized in Session 8, see `docs/DECISIONS.md`).
- **IndexedDB in tests**: jsdom has no IndexedDB implementation, so
  `vitest.setup.ts` imports `fake-indexeddb/auto` globally. Tests that need
  _isolated, scripted_ DB state (`persistence/*.test.ts`,
  `timer/timerStore.test.ts`, `sessions/sessionStore.test.ts`, and anything
  that transitively persists) replace `globalThis.indexedDB` with a fresh
  `IDBFactory` in `beforeEach` and call `persistence/db.ts`'s
  `_resetDbForTests()` alongside it, since `openCubeDB()` otherwise caches
  its connection across tests in the same file.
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

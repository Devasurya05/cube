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
  **and again after every subsequent move** (`persistInProgressCheckpoint()`,
  docs/DECISIONS.md's Foundation Completion Pass entry — this closes a real
  gap the Session 11 debt inventory flagged: previously only the
  pre-solve checkpoint was ever written, so a crash mid-solve recovered as
  `ATTEMPT_ABORTED` with the scramble but none of the moves actually made;
  see `timer/attemptRecovery.ts`) and the finalized, `validateAttempt`-checked
  record at `stopTimer()`. Cube state itself is never snapshotted — it's
  cheaply re-derivable from the scramble + move history via `applyAlg`, so
  storing it would be pure redundancy.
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

- `input/moveIds.ts` — enumerates the 36 moves of the grammar (18 face
  turns + 9 slice moves + 9 rotations, docs/DECISIONS.md D-019) and converts between a `Move` and its notation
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
- `input/KeybindEditor.tsx` — lists all 36 moves; clicking one enters a
  "press a key" capture mode. A conflicting key is rejected inline, naming
  the move that already owns it, and the binding is left unchanged.
  Export downloads the current keymap as JSON; Import re-validates a
  selected file with the same Zod schema and applies it atomically (a
  corrupt or invalid file changes nothing and shows an error).
- **Touch & mouse — continuous "grab and follow" drag** (Foundation
  Completion Pass, replacing Phase 3's discrete classify-at-release model;
  full design rationale in `docs/DECISIONS.md`):
  - `input/resolveSwipe.ts` — **pure** geometry, fully unit-tested
    (`resolveSwipe.test.ts` exhaustively checks all 6 faces × 9 stickers ×
    4 candidate directions and asserts **zero** dead zones — every one of
    the 216 combinations now resolves to a real move). Given which
    physical face was touched, the touched cubie's lattice position, and a
    candidate direction (one of that face's own row/column axes, itself
    picked from the drag delta by `pickSwipeDirection3D`), it resolves
    which base to turn **purely from the touched coordinate's sign** — no
    scoring: positive picks the positive face (R/U/F), negative the
    negative face (L/D/B), and — new since M/E/S exist (D-019) — an exact
    zero picks that axis's slice move, which is what closes the old
    center-sticker and half-of-every-edge dead zones. Plain vs. prime is
    decided by comparing the drag direction against the touched point's
    exact _instantaneous_ rotation tangent (`axisTangent`, the analytic
    derivative of `rotateAboutAxis` at θ=0) rather than the old model's
    _net_ full-quarter-turn displacement — a chord across 90° is a poor
    proxy for "which way did the user drag," and degenerates exactly for a
    piece already at a lattice extreme (the old corner dead zone).
  - `scene/dragTurn.ts` — **pure** continuous-tracking math, unit-tested
    including a direct numeric cross-check against `rotateAboutAxis` (not
    just the hand derivation): `angleAtPointOnAxis` converts a 3D point on
    the rotation plane into a signed angle (the live rotation value
    itself); `decideDragCommit` is the release-time commit-vs-spring-back
    decision (past the halfway angle, or a fast flick regardless of
    distance — never a double turn via drag, matching the prior touch
    semantics).
  - `scene/turnHandoff.ts` — a one-shot, non-reactive handoff so a
    committed drag's settle animation continues from wherever the live
    drag left off instead of visually snapping back to 0 and replaying the
    whole turn; `scene/useTurnAnimation.ts`'s `settleDurationMs` scales the
    settle duration down proportionally to how much of the turn is already
    done.
  - `scene/useStickerDragGesture.ts` — the R3F-dependent orchestration:
    needs `useThree()` for the camera/raycaster, so it lives in `scene/`
    to be mounted inside `<Canvas>`, but (like its Phase 3 predecessor)
    never calls `dispatchMove` itself — only an `onMove` callback prop
    supplied from outside `scene/` (`App.tsx`, via `CubeScene`'s
    `onStickerMove` prop). On a drag crossing a small pixel threshold, it
    locks onto one layer (via `resolveSwipe`'s axis selection) and, every
    frame after that, raycasts the current pointer position onto the
    plane perpendicular to that axis passing through the touched layer —
    plane-intersection, not raw 2D screen deltas, for perspective
    robustness at off-center drag positions — converting the intersection
    to a live angle that `scene/Cube.tsx` renders in real time (see its
    `liveLayer`/`liveAngleRef` props, applied independently of and
    alongside the ordinary moveLog-driven animation). **Two-finger touch
    orbits, one finger on the cube turns it**: a window-level pointer
    count (a ref, never React state) gates whether a sticker drag is even
    allowed to lock — a second finger joining cancels any in-progress
    gesture (spring-back, no move) and hands off to `OrbitControls`, whose
    `touches` prop (`CubeScene.tsx`) is configured so one- and two-finger
    touch orbit identically.
  - Verification: the pure math is exhaustively unit-tested (including the
    `rotateAboutAxis` cross-check). The interactive layer itself —
    raycasting, live tracking, commit/spring-back, orbit gating — is
    verified end-to-end against a **real** Chromium via
    `e2e/touchDrag.spec.ts` (Playwright, not this project's Browser-pane
    dev tool, which has no working `requestAnimationFrame` in this
    environment — confirmed directly, 0 frames measured over 1000ms — so
    R3F's pointer raycasting, gated on its render loop, can't be exercised
    there at all). This closes a real, long-standing gap: every session
    since Phase 3 could only unit-test the resolution math and had to flag
    the actual on-screen behavior as environment-unverifiable.
- `input/gamepadBindings.ts` + `input/useGamepadInput.ts` — a default
  buttons-only mapping (bumpers/triggers → L/R plain+prime, face buttons →
  U/D plain+prime, d-pad → F/B plain+prime; no analog stick, no haptics,
  no per-controller profiles, per D-015) plus a Shift-like modifier layer
  for slice moves: back/select is held (never pressed alone) as
  `MODIFIER_BUTTON`, and start/left-stick-click/right-stick-click each
  give plain M/E/S normally or M'/E'/S' while the modifier is held — every
  one of the 6 slice-move variants has a real default binding, not just 4
  of 6 (docs/DECISIONS.md D-019). This is the app's first gamepad
  modifier; no move outside the 3 slice axes has a modified variant, so
  holding the modifier while pressing any other bound button just
  produces that button's plain move, unchanged. Not UI-editable, same as
  the rest of the gamepad mapping (Phase 3 doesn't require a gamepad
  rebind editor). Also drives a `requestAnimationFrame`
  poll that only runs while at least one gamepad is actually connected —
  the Gamepad API has no button-press event, so polling is unavoidable
  once something is connected, but ROADMAP.md Phase 3 requires zero
  per-frame cost when nothing is.

### Default keymap

**Redesigned from scratch for hand ergonomics** in the Foundation
Completion Pass (Session 12) — this supersedes the keymap-specific parts
of the original notation-oriented layout documented by D-019 (see
`docs/DECISIONS.md`'s new entry for the full writeup). The old layout gave
each move base one QWERTY column in roughly alphabetical order (`U`/`J`/`M`
etc.), which read cleanly on paper but had no relationship to finger
speed, hand grouping, or how often a move is actually used. The new layout
is built from 5 explicit rules, in priority order:

1. **Frequency → finger strength.** Index (fastest/most accurate) >
   middle > ring > pinky. The 12 move bases are ranked by roughly how
   often they occur in real solving — U, R highest; F, L next; D, B, y
   mid-tier; M, x lower; z, E, S lowest — and assigned to fingers in that
   order.
2. **Frequency → row, within a base's own plain/prime/double.** Plain (by
   far the most common variant) sits on the **home row** (zero travel);
   prime on the **top row**; double — the rarest variant — on the
   **bottom row**, generally the hardest for most typists to hit quickly.
   (The old layout put plain on the top row and prime on home — a real
   defect, since it asked for a reach on the single most common keystroke
   of all. This corrects it.)
3. **The two touch-typing anchor keys (`f`, `j`) go to the two most-used
   moves, split across hands.** `f`/`j` are the only two keys with a
   physical home-position bump on every keyboard — the fastest keys to
   find and return to blind. U (left hand, `f`) and R (right hand, `j`)
   dominate usage and alternate constantly in cubing's most common trigger
   ("sexy move", `R U R' U'`) — splitting them across hands means that
   trigger (`j f u r`) alternates hands on every keystroke, which is
   faster and less fatiguing than same-hand repeats (the same reason
   alternating-hand words are easier to touch-type than same-hand ones).
   This is a deliberate trade against letter mnemonics: key `u` is _not_
   bound to move `U` (it's `R'`), and key `r` is _not_ bound to move `R`
   (it's `U'`). Physical speed on the two most-used moves in the grammar
   was judged more valuable than the letter coincidence.
4. **Related moves cluster by hand when they don't need to alternate.** L
   and U (both left hand) sit on adjacent home-row keys (`g`, `f`) because
   F2L insertions like `L' U' L U` are typically executed as one small
   same-hand motion, not rapid cross-hand alternation. M (right hand) was
   deliberately _not_ clustered with L (its "parent" face by rotation
   direction) specifically because M repeats against U in patterns like
   the H-perm (`M2 U M2 U2 M2 U M2`) — keeping M on the opposite hand from
   U makes that repeated pattern alternate hands too.
5. **Rarest moves get the least accessible keys.** `z` and `E`/`S` (the
   two least-used slice moves) land on the pinky and number-row positions.

This uses every letter A–Z (the old layout excluded `V`), plus 4
punctuation keys and 6 digits (`1 2 3 8 9 0` — `4 5 6 7` are deliberately
left free):

| Base | plain | prime | double |     | Base | plain | prime | double |
| ---- | ----- | ----- | ------ | --- | ---- | ----- | ----- | ------ |
| U    | `f`   | `r`   | `v`    |     | F    | `h`   | `y`   | `n`    |
| L    | `g`   | `t`   | `b`    |     | R    | `j`   | `u`   | `m`    |
| B    | `d`   | `e`   | `c`    |     | D    | `k`   | `i`   | `,`    |
| y    | `s`   | `w`   | `x`    |     | M    | `l`   | `o`   | `.`    |
| z    | `a`   | `q`   | `z`    |     | x    | `;`   | `p`   | `/`    |
|      |       |       |        |     | S    | `1`   | `2`   | `3`    |
|      |       |       |        |     | E    | `8`   | `9`   | `0`    |

Left column = left hand (U/L/B/y/z), right column = right hand
(F/R/D/M/x/S/E) — reading top-to-bottom within each column is finger order
(index, index, middle, ring, pinky), matching rule 1. `input/keymap.ts`'s
doc comment has the full per-move rationale.

Fully remappable via the keybind editor; this is only the shipped default.
A saved keymap from before this redesign (or before slice moves existed)
will fail the keybind schema's completeness check (every move must have a
binding _and match the current default set_) and reset to the new
defaults, surfacing the existing dismissible "your saved keybinds couldn't
be loaded" notice — the same fallback path already built for any other
corrupted/incompatible saved keymap, not new code.

## Settings panel

`settings/SettingsPanel.tsx` replaces the temporary Phase 2 dev panel:
Scramble/Reset, reduced-motion toggle, theme selector, a collapsible
`KeybindEditor`, and a collapsible `controls/ControlsReference`. Real cube
input is now keyboard/touch/gamepad (all wired in `App.tsx`) — this panel
is session controls and preferences, not per-move buttons.

## Controls discoverability (Foundation Completion Pass)

`controls/ControlsReference.tsx` — a small, static cube-net diagram (the
standard unfolded-cube cross layout: U above F, D below F, L/F/R/B in a
row) showing which currently-bound key turns each of the 6 main faces,
plus a compact legend for touch/mouse drag semantics and the gamepad
modifier layer. Reads live from `useKeybindStore`, so a rebound key shows
immediately. Deliberately not a tutorial (no steps, nothing to dismiss)
and deliberately limited to the 6 plain face-turn keys — the mapping a
newcomer actually needs first; prime/double/slice/rotation keys stay in
the full `KeybindEditor`, one click away via the adjacent "Keybinds"
toggle, so this diagram doesn't duplicate that 36-row list. Addresses the
Session 11 audit's discoverability finding (no visual key-to-face
relationship, no in-app sign the gamepad modifier layer exists) alongside
that session's earlier discoverability work (KeybindEditor's
Face-turns/Slice-moves/Cube-rotations sections, arrow-key glyphs).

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
- `e2e/touchDrag.spec.ts` — Foundation Completion Pass: the touch/mouse
  drag gesture (`scene/useStickerDragGesture.ts`) end-to-end against a
  real, rendering Chromium — a full deliberate drag commits a move; a
  sub-lock-threshold drag never turns the cube; a slow drag released below
  the commit angle springs back; repeating the same drag 4 times returns
  to solved (consistent resolution + the engine's own move⁴=identity
  invariant); a real two-point gesture (`CDPSession.send('Input.dispatchTouchEvent')`
  — Playwright's high-level `touchscreen` API is single-touch only) orbits
  rather than turning. This is the first environment able to exercise any
  of this: this project's Browser-pane dev tool has no working
  `requestAnimationFrame` here (confirmed directly, 0 frames measured over
  1000ms), which gates R3F's own pointer raycasting, so nothing
  interactive could be driven there — Playwright launches an independent,
  genuinely rendering Chromium with no such limitation. One of the 5 tests
  (repeating a drag 4 times in a tight loop) needed a short settle pause
  between reps to be reliable — the commit handoff and its settle
  animation (`turnHandoff.ts`) need a moment to land before the next drag
  starts; see the spec's own comment.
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
  WebGL/Canvas context (plus, for the gesture hook, real
  `requestAnimationFrame` + pointer delivery) jsdom doesn't provide —
  `scene/CubeScene.tsx` and `scene/useStickerDragGesture.ts` — are
  excluded from the enforced threshold, verified via `e2e/touchDrag.spec.ts`
  (a real Chromium) instead. The pure geometry/decision logic these call
  into (`resolveSwipe.ts`, `scene/dragTurn.ts`, `scene/turnHandoff.ts`) is
  fully unit-tested independently, and `scene/Cube.tsx`'s liveLayer
  rendering path — the one piece of the drag gesture that _doesn't_ need
  raycasting to test — has its own headless integration coverage in
  `scene/Cube.liveDrag.test.tsx`.

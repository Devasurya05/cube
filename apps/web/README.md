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

## Temporary dev panel

`devpanel/DevPanel.tsx` is a stand-in for real input (keyboard/mouse/touch/
gamepad, Phase 3) — buttons for all 27 moves plus scramble/reset/reduced-
motion/theme controls. It is explicitly temporary and is removed once
Phase 3 ships real input.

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
- Coverage (`vite.config.ts`) is scoped to non-component logic per
  `ARCHITECTURE.md` §10's 80%-lines floor: `main.tsx` (bootstrap),
  `theme/types.ts` (no executable lines), and `scene/CubeScene.tsx` (a
  thin Canvas/lighting/OrbitControls composition needing real WebGL) are
  excluded from the enforced threshold, though `CubeScene.tsx` was
  exercised manually via the dev server.

# TASKS.md — Phase Status & Session Log

> Companion to `SESSION_HANDOFF.md`. The authoritative per-phase Success
> Checklists live in `docs/ROADMAP.md` — this file is a thin status rollup
> (so it doesn't drift out of sync with ROADMAP's own checklists) plus an
> append-only session log with the verification detail ROADMAP.md doesn't
> carry, plus a ready-to-paste resume prompt for a fresh conversation.

---

## Phase Status Rollup

(Full checklist detail for each phase is in `ROADMAP.md`. This is only a status marker.)

- [x] **Phase 0 — Repository & Toolchain** — done, all 6 checklist items verified (see session log below)
- [x] **Phase 1 — The Cube Engine (pure logic)** — done, all 8 checklist items verified (see session log below)
- [x] **Phase 2 — 3D Rendering & Camera** — **fully closed.** All 7 checklist items resolved: 6 independently verified and passing cleanly; the 7th (p95 frame-time) is measured under both normal and throttled conditions — clean on normal hardware (p95 ~16.7–17ms, vsync-bound), a real but root-caused shortfall under the roadmap's 4× CPU-throttle stress condition (p95 ~50ms, traced to Three.js's inherent per-material WebGLRenderList sort/state-management cost, not app code) — owner-reviewed and accepted as a documented trade-off, same treatment as the Lighthouse gap. Lighthouse (≥ 90) measured ~85–90 across 10 runs (local + deployed); investigated (100% of "unused JS" is framework code, not app code) and accepted as an inherent trade-off of the pinned 3D stack + the instant-render product requirement. Heap-snapshot measured clean (Session 5, ~0 drift across 10 cycles). A post-phase engineering audit found and fixed one real bug (Session 4), and a further stabilization pass (Session 5) upgraded Vite/Vitest to resolve all known `pnpm audit` vulnerabilities, re-verified the audit fixes, and completed both previously-deferred performance validations — see session log below.
- [ ] Phase 3 — Input System & Keybinds — not started
- [ ] Phase 4 — Timer, Sessions & Offline Persistence — not started
- [ ] Phase 5 — Accounts, Cloud Sync & Server Validation — not started

**Current focus:** Phase 2 is fully closed (Session 5 stabilization pass reported and owner-accepted). Ready to begin Phase 3 (Input System & Keybinds) — see the Resume Prompt below for the exact kickoff message.

---

## Session Log

### Session 1 — 2026-07-23 — Phase 0 implementation

**Built:**

- Moved the four founding docs into `docs/` (per `ARCHITECTURE.md` §2 repo layout).
- `git init`'d the repo (branch `main`).
- Scaffolded pnpm workspace root: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json` (TS strict + extra strictness flags), `.gitignore`.
- Scaffolded `packages/cube-engine`: empty placeholder (`export {};`), `dependencies: {}`, `tsconfig.json` + `tsconfig.build.json` (typecheck vs. emit split), one placeholder Vitest test, `README.md` stub.
- Scaffolded `apps/web`: React 18 + Vite placeholder page, `@testing-library/react` + `@testing-library/jest-dom` wired for RTL tests, one placeholder test.
- ESLint flat config (`eslint.config.js`) with a `no-restricted-imports` rule scoped to `packages/cube-engine/**` blocking any import matching `**/apps/**` / `apps/*` / `apps`.
- Prettier config + `.prettierignore`.
- Husky (`prepare: husky` + `.husky/pre-commit` running `pnpm exec lint-staged`) + `.lintstagedrc.json` (eslint --fix + prettier --write on staged files).
- GitHub Actions workflow (`.github/workflows/ci.yml`): checkout → pnpm/action-setup → setup-node (cache: pnpm) → install --frozen-lockfile → lint → typecheck → test → build.

**Verified (exact commands):**

- `pnpm install` — succeeded, 330 packages, husky prepare ran.
- `pnpm lint` (`eslint .`) — clean.
- `pnpm -r run typecheck` — both packages clean. (One fix needed: `apps/web/tsconfig.json` had to add `vitest.setup.ts` to its `include` array — the `@testing-library/jest-dom/vitest` ambient type augmentation wasn't visible to `tsc --noEmit` otherwise, since that file sat outside `src/`.)
- `pnpm -r run test` — 1 passing test in each package (cube-engine: trivial assertion; web: renders `App` and asserts placeholder text via RTL).
- `pnpm -r run build` — cube-engine emits `dist/` via `tsc -p tsconfig.build.json`; web builds via `vite build` (142.58 kB / 45.79 kB gzip — well under the 450 KB budget, expected since there's no real feature code yet).
- **ESLint boundary proof:** temporarily added `import { App } from '../../apps/web/src/App'` to `packages/cube-engine/src/index.ts` → `pnpm lint` failed with the expected `no-restricted-imports` error naming the rule and the architectural reason → reverted → lint clean again.
- **Pre-commit hook proof:** staged a deliberate `const unusedLintTrap = 1;` in `packages/cube-engine/src/index.ts`, ran `git commit` → husky's pre-commit ran `lint-staged` → `eslint --fix` caught `@typescript-eslint/no-unused-vars` → commit was rejected (exit 1) before anything was recorded → reverted the file, confirmed lint clean, re-staged.
- **Real initial commit:** `82d19ba` — "Phase 0: pnpm monorepo scaffolding, toolchain, and CI" — pre-commit hook ran for real (auto-fixed formatting via prettier on staged files, no errors) and succeeded.
- **Pushed** to `https://github.com/Devasurya05/cube` (public repo, created empty by the user, no README/.gitignore/license initialized on GitHub's side to avoid a conflicting initial commit).
- **GitHub Actions confirmed green on GitHub's own runners** (not just locally): polled `api.github.com/repos/Devasurya05/cube/actions/runs` — run `29988279048`, event `push`, conclusion `success`; checked individual job steps — Lint/Typecheck/Test/Build all `success` independently.
- **Branch protection** enabled by the user via GitHub Settings → Branches (required status check on `main`); confirmed via `GET /repos/Devasurya05/cube/branches/main` → `"protected": true`.
- **Cloudflare Pages** deployed by the user (root dir `/`, build command `corepack enable && pnpm install --frozen-lockfile && pnpm --filter web run build`, output `apps/web/dist`) → live at `https://cube-4ta.pages.dev`; verified `curl` returns HTTP 200 and the exact built placeholder markup.

**Environment quirk (local only, not a repo concern):** this sandbox can't run `corepack enable` (no write access to `C:\Program Files\nodejs`, `EPERM`). Worked around locally by using `corepack pnpm <args>` directly, and later by adding a one-line shim at `C:\Users\DELL\bin\pnpm` (outside the repo) forwarding to `corepack pnpm "$@"`, since `C:\Users\DELL\bin` was already on PATH. CI is unaffected — `pnpm/action-setup` sets up `pnpm` properly on GitHub's runners, confirmed by the successful Actions run above.

**Result:** All 6 Phase 0 Success Checklist items satisfied; no Failure & Rollback Trigger violated (no Nx/Turborepo/Docker added, no extra packages/apps created, no TS strict flags weakened, Cloudflare deploy required no paid step). Reported to the owner in full (summary / checklist mapping / rollback confirmation / assumptions) and awaiting approval to start Phase 1.

**Handoff note for next session:** if this conversation continues, no action needed — pick up at Phase 1 once approved. If resuming in a **new** conversation, use the Resume Prompt below.

### Session 2 — 2026-07-23 — Phase 1 implementation

**Built:** the complete `packages/cube-engine` public API (`ARCHITECTURE.md` §3.4): cubie-level state model + facelet serialize/deserialize with full reachability validation, v1 move grammar (parse/format/apply/invert), seeded random-move + case-based scrambling, event types + `validateAttempt` (§4). Internals: `geometry.ts` (quarter-turn rotation formulas), `faceGrid.ts` + `slots.ts` (facelet layout and corner/edge/center index tables, generated from one set of face definitions rather than hand-transcribed), `moveTables.ts` (move application via facelet-permutation + decode, not hand-derived cubie orientation deltas — deliberate, see README §7), `alg.ts`, `moves.ts`, `prng.ts` (seeded, no `Math.random`), `caseData.json` (Sune/Anti-Sune/T-OLL/T-perm), `scramble.ts`, `events.ts`, `validateAttempt.ts`, `index.ts` barrel.

**Two real bugs found and fixed by the test suite (not cosmetic):**

1. **Corner orientation chirality.** A fixed axis-rank facelet order (U/D, F/B, R/L) traces a consistent rotation direction for only 4 of the 8 corners; the other 4 (`x*y*z = -1`) needed F/B and R/L swapped, or "orientation" silently expressed a reflection (physically impossible) instead of a rotation. Caught by the very first `deserialize(serialize(x))` check after wiring up move application — see `docs/cube-engine/README.md` §3 for the full table and derivation.
2. **Reachability parity check was incomplete.** The classic "corner permutation parity must equal edge permutation parity" is only valid when centers never move. Since the v1 grammar includes `x`/`y`/`z` whole-cube rotations that do move centers (against fixed world-space slots in this model), a lone `x`/`y`/`z` from solved is corner-parity-even/edge-parity-odd/center-parity-odd — the 2-way check rejected it as unreachable. Fixed to a 3-way XOR across corners+edges+centers. Caught by the 10,000-iteration property suite, not the smaller hand-written tests — this is exactly why ROADMAP requires the large randomized run.

**Verified (exact commands):**

- `pnpm lint` / `pnpm -r run typecheck` / `pnpm -r run build` — all clean across both packages.
- `pnpm -r run test` — 79 tests across 14 files in cube-engine (plus apps/web's 1), including a 10,000-iteration-per-property suite (`properties.test.ts`, ~3 min locally); coverage 96.91% lines / 96.12% branches (minimum gate 90%, target 95% — `ARCHITECTURE.md` §10 / `DECISIONS.md` D-016).
- Known-answer fixtures (5) and published algorithm identities (3) in `knownAnswer.test.ts` — each derived independently from the documented rotation formulas, not copied from running the code.
- `validateAttempt` accepts a synthetic valid attempt and rejects all 5 required reasons (non-solved final state, non-monotonic `t`, sub-500ms solve, malformed move, scramble/seed mismatch), plus several additional well-ordering cases.
- Purity grep test (`purity.test.ts`) enforced in the suite itself, not just a one-off manual check.
- **Deno compatibility:** found a real ESM issue — extensionless relative imports (fine under the workspace's default `Bundler` resolution) fail under Deno/strict Node ESM. Fixed by switching `packages/cube-engine/tsconfig.json` to `NodeNext` (explicit `.js` extensions on every relative import; JSON import needed `with { type: 'json' }`) — scoped to this package only, `apps/web` untouched. Added `denoland/setup-deno` + `deno test --no-check` (against the _built_ `dist/`, not source) as a new `cube-engine-deno` CI job, running in parallel with the main `ci` job.
- Pushed as commit `0d9618c`; confirmed both GitHub Actions jobs (`ci` and `cube-engine-deno`) green on GitHub's own runners, all steps individually `success`.

**Environment note (local only):** Deno wasn't preinstalled in this sandbox; installed via the official `https://deno.land/install.ps1` script to `C:\Users\DELL\.deno\bin\deno.exe` (outside the repo) to test locally before pushing. CI installs its own Deno via `denoland/setup-deno@v2`, independent of this.

**Result:** All 8 Phase 1 Success Checklist items satisfied; no Failure & Rollback Trigger violated (no rendering/DOM/React/persistence/networking code added to the engine; no slice/wide moves, NxN, random-state scrambling, or solver implemented; public API surface matches §3.4 exactly plus one `DECISIONS.md`-logged addition; the two bugs above were fixed in the model itself, not papered over with special cases). Reported to the owner in full and awaiting approval to start Phase 2.

**Handoff note for next session:** if this conversation continues, no action needed — pick up at Phase 2 once approved. If resuming in a **new** conversation, use the Resume Prompt below.

### Session 3 — 2026-07-23 — Phase 2 implementation

**Built:** the full client rendering layer per `ARCHITECTURE.md` §5 and `ROADMAP.md` Phase 2.

- `apps/web/src/store/cubeStore.ts` — Zustand store holding `cubeState` plus an append-only, capped (512-entry) `moveLog` of `{ move, before, after }` entries. `dispatchMove`/`dispatchAlg`/`scramble`/`reset` are the _only_ place `applyMove`/`applyAlg`/`generateScramble` are called from `apps/web`.
- `apps/web/src/store/settingsStore.ts` — reduced-motion state (OS `prefers-reduced-motion` OR an in-app override).
- `apps/web/src/theme/` — `CubeTheme` type + three themes (`default` glossy, `colorblind-safe` using the Okabe-Ito palette, `high-contrast` matte/pure-black-body) + `ThemeContext` (the one sanctioned React Context use per `ARCHITECTURE.md` §1).
- `apps/web/src/scene/cubeGeometry.ts` — pure functions deriving the 26 rendered cubies from a 54-char facelet string (not from `cp/co/ep/eo/cc`), plus the move axis/sign/layer-membership table and per-move visual turn angle, independently re-derived from `packages/cube-engine/README.md`'s public §1/§2/§6 tables.
- `apps/web/src/scene/useTurnAnimation.ts` — consumes the store's `moveLog`; exposes `displayState` (lags the store during an in-flight turn) and `activeLayer`; the continuously-changing rotation angle lives in a ref mutated inside `useFrame`, never in React state, so a 60fps turn doesn't force a re-render every frame.
- `apps/web/src/scene/CubieMesh.tsx` / `Cube.tsx` — one shared `BoxGeometry` for all 26 cubies; per-theme materials built once and disposed on theme change/unmount; `Cube.tsx` imperatively mutates each cubie's `<group>` position/rotation in `useFrame` for the animated layer, settles everyone else via a `useEffect` keyed on `[cubies, activeLayer]`.
- `apps/web/src/scene/CubeScene.tsx` — `Canvas`, two directional lights + ambient, a procedural `<Stars>` background (no HDRI/network asset — offline-safe), `OrbitControls` (drag/touch, no pan).
- `apps/web/src/devpanel/DevPanel.tsx` — temporary buttons for all 27 moves (18 face + 9 rotation) plus scramble/reset/reduced-motion/theme controls.

**One real bug found and fixed by the test suite (not cosmetic):** the first version of `scene/sceneAssertion.test.tsx` failed 49 of 50 tests, always on the cubies that had just finished animating, always showing pre-move colors. Root cause: `@react-three/test-renderer`'s `advanceFrames()` invokes `useFrame` callbacks _outside its own `act()` boundary_, so the `setDisplayState`/`setActiveLayer` calls inside `useTurnAnimation`'s `useFrame` callback were scheduled but never flushed to a re-render before the test's assertions ran. Fixed by wrapping every `advanceFrames()` call in `act()` too (see the `advance()` helper in that test file, and `apps/web/README.md`'s testing-notes section). Confirmed via direct instrumentation (temporary `console.log`s in the hook, removed after) that this was a test-harness-only issue — a real browser's `requestAnimationFrame` loop flushes React 18 state updates on its own; nothing about the actual `useTurnAnimation`/`Cube.tsx` logic needed to change.

**Two deliberate stack decisions, not escalated (both stay within pre-approved deps):**

1. `@react-three/fiber@^8` / `@react-three/drei@^9`, not latest — the newest majors (fiber v9, drei v10) require React 19; React is pinned to 18 (`ARCHITECTURE.md` §1). No `DECISIONS.md` entry needed: these are the pre-approved packages, just pinned to the React-18-compatible major.
2. `three@0.165.0`, not latest (`0.185.1`) — the latest `three` triggers a `THREE.Clock` deprecation warning inside `@react-three/fiber@8.x`'s internal render loop (harmless functionally, but violates the "no console warnings" Definition of Done). Confirmed via the dev server that this warning does **not** appear in a real browser — it's specific to the Vitest/test-renderer module-resolution path (a separate, unrelated "Multiple instances of Three.js being imported" warning does still appear there, confirmed harmless the same way). `0.165.0` avoids the Clock warning entirely.

**New dependency (logged, `docs/DECISIONS.md` D-017):** `@react-three/test-renderer@8.2.4`, dev-only, to headlessly mount the real `<Cube>` component in Vitest (jsdom has no real WebGL) for the state-to-scene assertion tests.

**Fixed a latent Phase 0/1 gap:** `apps/web` now depends on `cube-engine`'s built output (`workspace:*`), but `dist/` is gitignored and CI runs `test`/`typecheck` _before_ `build` — a fresh clone would fail. Fixed by having the root `"prepare"` script run `tsc -p packages/cube-engine/tsconfig.build.json` directly (not a nested `pnpm --filter` call, which can't resolve the local `pnpm` shim under `cmd.exe` — see the new environment-quirk row in `SESSION_HANDOFF.md` §4), so `dist/` exists immediately after `pnpm install`, before any gate runs.

**Verified (exact commands and results):**

- `pnpm lint` / `pnpm -r run typecheck` / `pnpm -r run build` — all clean across both packages. Bundle: `981.26 kB` raw / **`273.43 kB` gzip** (budget ≤ 450 KB — comfortably under).
- `pnpm -r run test` — cube-engine unchanged (79 tests, 97.04% lines / 96.12% branches — confirms Phase 1 untouched); apps/web **90 tests** (up from 1), **99.29% lines / 95% branches** on the coverage-enforced non-component-logic set (80% floor, newly wired up this session — `apps/web/vite.config.ts`).
- **State-to-scene assertion** (`scene/sceneAssertion.test.tsx`, using `@react-three/test-renderer` — no real WebGL needed): mounts the actual `<Cube>` component and asserts the rendered scene (cubie positions + per-face material colors) matches `serialize()` output for: the solved state; all 18 face moves × 3 suffixes + all 9 rotations × 3 suffixes (27 single-move tests); **20 randomized scrambles** (seeded, reproducible) — the exact roadmap requirement; reduced-motion (single realistic 1/60s frame tick already shows the final state, no interpolation); and two rapid-fire tests (20 moves dispatched back-to-back, one proving no dropped/duplicated turns, one measuring simulated real-time-to-settle at realistic 60fps frame deltas and asserting it's under the 2s budget).
- **Purity** (`scene/purity.test.ts` + a new `no-restricted-imports` ESLint rule scoped to `apps/web/src/scene/**` excluding its own test files): grep-proof that the scene directory never calls `applyMove`/`applyAlg`/`useCubeStore.setState`/`useSettingsStore.setState` or any store-mutator method. Proved the ESLint rule fires correctly by temporarily adding a forbidden import, confirming the error, then reverting (same pattern as Phase 0's boundary-rule proof).
- Pushed as commit `2e9bc5e`; GitHub Actions confirmed green on GitHub's own runners (poll: run `30011448882`, conclusion `success`).

**What could _not_ be independently verified in this session (honest accounting):**

- **Lighthouse desktop performance ≥ 90 (checklist item) — measured, not cleanly passing.** Ran Lighthouse 10 times total (headless Chrome, desktop preset): 7 runs locally against the production build (`vite preview`) — 84, 90, 90, 89, 89, 88, 89 — and, after pushing, 3 more runs against the **actual deployed Cloudflare Pages preview** (`https://cube-4ta.pages.dev`, confirmed serving this exact build by matching content-hashed asset filenames) — 85, 86, 86. Overall range 84–90 across both environments, clustering mostly 85–89, average ~87.5. **This does not reliably clear the ≥90 budget**, including against the roadmap's own specified measurement context (the deployed preview). LCP was excellent every single run (0.5–0.8s vs. a 2.0s budget) and CLS was 0; the shortfall is entirely Total Blocking Time (~270–370ms local, ~310–320ms deployed), attributable to Three.js/React Three Fiber's own initialization work (confirmed via `bootup-time`/`mainthread-work-breakdown` audits — ~840ms of script evaluation, not GPU rendering, which was only ~17ms). Attempted the textbook fix (code-splitting `CubeScene` via `React.lazy`+`Suspense`) and re-measured: **no improvement** (88–90, same range) — the heavy chunk still executes immediately on mount regardless of how it's fetched, since nothing gates _when_ it runs (only deliberately delaying the cube's own appearance would help, which would contradict VISION's "instantly responsive cube" requirement, so that trade-off was rejected). Reverted the added complexity since it didn't fix the measured problem. Since the deployed-URL numbers are close to the local sandbox numbers, "it's just the sandbox" is not a full explanation — this reads as a real, if modest, shortfall against the budget as currently measured, most plausibly explained by Three.js/R3F's bootstrap cost being a genuine, inherent consequence of the pinned 3D stack combined with rendering the cube immediately (a hard product requirement). Flagging for the owner's decision rather than resolving unilaterally: accept as an inherent stack cost, ask for a real-hardware/real-browser Lighthouse run for comparison (this sandbox's CPU may still not be representative), or invest in deeper optimization (e.g., revisiting material/light complexity) in a follow-up.
- **p95 frame time ≤ 16.7ms during a scripted 100-move replay at 4× CPU throttle** and **heap snapshot after 10 mount/unmount cycles** — both require live DevTools protocol access (performance/memory profiling) against a real, composited browser tab. The Browser tool's tab in this session was never actually composited (confirmed directly: a script awaiting `requestAnimationFrame` timed out after 30s, and `preview_start`'s own screenshot call errored with "the Browser pane is not displayed, so the page is not compositing frames") — a session/environment limitation, not a code issue. Engineered specifically for both budgets regardless (shared geometry/materials created once and disposed on unmount per `ARCHITECTURE.md` §5; the smooth per-frame animation path mutates Three.js objects directly via refs and never touches React state, so a turn in progress doesn't force a 60fps React re-render — see `apps/web/README.md`), but did not literally measure them. Recommend the owner (or a future session with a working Browser pane) run the DevTools performance/memory profile manually per §10.1's own "measured, not aspirational" standard before treating this as fully closed.

**Result:** 6 of 7 measurable Success Checklist items independently verified and passing; the Lighthouse item was measured (10 runs, local + deployed) and does not reliably clear the ≥90 budget — a real, modest shortfall rather than a clean pass, flagged for the owner's decision rather than resolved unilaterally. Two further items (p95 frame-time, heap snapshot) could not be measured at all this session due to a Browser-pane compositing limitation (engineered for, not verified). No Failure & Rollback Trigger violated (no animation state/tween/Three.js objects in the Zustand store; no physics/post-processing/flourishes added; `cube-engine` was not modified to "help" rendering — the one engine-adjacent decision, building the scene from `serialize()` instead of `cp/co/ep/eo/cc`, is a pure rendering-layer choice that adds no new engine surface). Reported to the owner in full, including the above honest gaps, and awaiting approval to start Phase 3.

**Lighthouse follow-up (same session, after owner review):** owner asked for a brief investigation into the largest contributors before deciding whether to optimize further. Findings, via Lighthouse's own `unused-javascript`/`bootup-time`/`long-tasks` audits and the build's script treemap:

- The production bundle's own application code (everything under `apps/web/src`) is **~6 KB** of the 970 KB raw bundle — effectively noise. The other ~964 KB is framework code: `three.module.js` alone is 658.9 KB raw (67% of the total), with React/React-DOM/`react-reconciler`/`@react-three/fiber` accounting for most of the remainder.
- Of the ~136 KB Lighthouse flags as "unused" (parsed/evaluated but not exercised by this page), **100% is inside framework files**: 102.5 KB in `three.module.js`, 14.2 KB in `react-dom`, 8.9 KB in `react-reconciler`, 2.6 KB in `@react-three/fiber`, 2.1 KB in `three-stdlib`'s `OrbitControls` — zero attributable to any file in `apps/web/src`. The two flagged main-thread long tasks (267ms, 94ms) are both inside that same single vendor-dominated bundle, not distinguishable as "our code" vs. "their code" at that granularity, but consistent with the above.
- This "unused" code isn't a sign of importing too much on our end (`@react-three/drei`, from which we use only two exports, contributes just 3 KB — tree-shaking is working correctly there): it's `three.js`'s own well-documented industry-wide limitation — its internal modules are too interdependent for bundlers to tree-shake away code paths (other geometry types, loaders, animation systems, etc.) that a minimal scene like ours never touches. This is not fixable by importing more precisely; three.js only officially supports importing from its single top-level entry point.
- Checked for one more class of easy win — an overly conservative build target forcing legacy-JS transpilation/polyfills — and ruled it out: no `browserslist` config and no explicit `build.target` exist, so Vite already uses its modern default baseline (`es2020`+); there's nothing to trim there.

**Conclusion: no further optimization was made.** The gap is an inherent trade-off of the pinned Three.js/React Three Fiber stack (`ARCHITECTURE.md` §1) combined with VISION's "instantly responsive cube" requirement, not a consequence of any code choice in this app. The only two ways to meaningfully move the score would be to eject the pinned 3D library or to delay the cube's first appearance — both out of scope (the first is a §12 stack decision, the second contradicts the product's core requirement). Given LCP (0.5–0.8s vs. a 2.0s budget) and CLS (0) are excellent and the actual bundle-size budget (450 KB gzip) is comfortably met at 273 KB, this doesn't read as materially affecting real user experience — a real user's first paint is fast and the cube appears immediately, which is what the score can't see. Leaving the Lighthouse checklist item as a documented, understood gap rather than continuing to chase it.

**Frame-time and heap-snapshot:** per the owner's instruction, left explicitly pending — to be validated manually on real hardware before Phase 2 is considered fully signed off, not approximated or waived here.

**Handoff note for next session:** if this conversation continues, no action needed — pick up at Phase 3 once approved. Phase 2 is otherwise fully signed off pending the owner's manual frame-time/heap-snapshot validation. If resuming in a **new** conversation, use the Resume Prompt below.

### Session 4 — 2026-07-23 — Post-Phase-2 engineering audit

**Owner requested a read-only, Senior-Staff-Engineer-style production readiness audit before starting Phase 3** — architecture drift, code quality, performance, React/R3F patterns, engine purity, security, testing, documentation, maintainability. No code changes during the audit itself; findings reported with severity/why/fix/urgency, then the owner approved a specific subset to actually fix.

**Audit findings (full detail was reported directly to the owner, not duplicated here in full):**

- **No architectural drift.** `packages/cube-engine/src` confirmed untouched since Phase 1 (diffed across every Phase 2 commit). Pure-observer/import-boundary rules still enforced and intact.
- **High-severity, confirmed bug:** `cubeStore.ts`'s `reset()` rewound `nextSeq` to 0, but `useTurnAnimation`'s private `consumedSeqRef` (which outlives a reset, since `Cube` stays mounted through it in the real app) didn't — so any move dispatched shortly after `reset()` compared as "already consumed" and silently skipped its animation, snapping instantly instead of playing the turn, for as many moves as it took to climb back past the old high-water mark. Reproduced and confirmed with a throwaway test (deleted after use, not committed) before reporting it; the existing 90-test suite never caught it specifically because every test mounts a _fresh_ `Cube` after calling `reset()`, which resets `consumedSeqRef` too and masks the interaction entirely.
- **Medium finding:** `apps/web/src/scene/cubeGeometry.ts`'s `MOVE_GENERATORS` table is a necessarily independent re-derivation of the engine's internal (unexported) rotation table — currently identical, but nothing detected future drift; existing tests only checked it against manually-hardcoded expectations, not real engine behavior.
- **Low findings:** three dead exports (`faceOf`/`rowOf`/`colOf`, zero external callers); no dedicated tests for `ThemeContext.tsx` edge cases or the (explicitly temporary) `DevPanel.tsx`.
- **Security:** `pnpm audit` reports 5 vulnerabilities (1 critical, 1 high, 3 moderate) across `vitest`/`vite`/`esbuild` — all dev-toolchain-only (dev-server request handling), not present in the shipped production bundle, and not exploitable given this project never runs a network-exposed dev server or `vitest --ui`. No patch exists within the pinned majors (already on latest `vite@5.4.21`/`vitest@2.1.9`) — fixing requires a major-version evaluation (vite 5→6, vitest 2→3), which the owner deferred as its own future task rather than doing now.
- Everything else audited (allocations, re-renders, Zustand/R3F patterns, memoization correctness) came back clean — verified rather than assumed (e.g., confirmed React 18 batches all `set()` calls from a scramble's dispatch loop into one re-render, and that `CubieMesh`'s memoization correctly bails out when `cubies` hasn't structurally changed).

**Fixed, per the owner's explicit approval (this session):**

1. **The reset/seq bug.** `cubeStore.ts`'s `reset()` no longer resets `nextSeq` — seq stays globally monotonic for the store's lifetime, which is all the fix requires (nothing else reads or depends on seq restarting at 0; confirmed via grep before changing it).
2. **Regression tests for it**, at two levels: a unit-level test in `cubeStore.test.ts` (seq after a post-reset dispatch must exceed the highest seq from before the reset) and an integration-level test in `sceneAssertion.test.tsx` that reproduces the exact real-app scenario (mount once, scramble, reset, dispatch, assert an actual mid-rotation frame occurs — not just that the final state is correct, which the bug's own instant-snap behavior would have satisfied anyway). Verified both by temporarily reverting the fix and confirming they fail, then restoring it and confirming they pass — a real regression guard, not a test that happens to pass either way. This also surfaced and fixed a second, pre-existing test (`caps the move log at 512 entries`) that had been silently relying on `nextSeq` starting at 0 — rewrote it to assert the log's _shape_ (strictly consecutive seq) instead of an absolute value.
3. **The `MOVE_GENERATORS` drift guard**, in `cubeGeometry.test.ts`: for all 9 move bases, applies a real quarter turn via `applyMove` from a scrambled state, tracks each piece's actual before/after position (via its unique sticker-color combination), and cross-checks that `moveAffectsPosition` correctly predicts which pieces move and that applying the predicted rotation formula (axis + angle) to a piece's old position lands exactly on its real new position — with one documented, verified exception (a center sitting exactly on the rotation axis is a geometric fixed point that still "affects" for animation purposes, true for both a face turn's own center and a whole-cube rotation's two axis-aligned centers). Verified this test actually catches drift by temporarily corrupting `R`'s sign in `cubeGeometry.ts`, confirming the test failed with a clear message, then reverting.
4. **Removed the three dead exports** (`faceOf`/`rowOf`/`colOf` — now file-private). Confirmed via `tsc --noEmit` that nothing outside the file referenced them.
5. **Added `ThemeContext.test.tsx`** (3 tests): throws outside a `ThemeProvider`, switches themes by id, falls back to `defaultTheme` for an unrecognized id. `ThemeContext.tsx` branch coverage went from 66.66% to 100%.

**Deliberately not fixed (owner's call, or judged out of scope for "right now"):** the vite/vitest major-version security bump (real upgrade risk, not a quick patch); `DevPanel.tsx` tests (temporary code, removed in Phase 3 anyway).

**Verified (exact commands):**

- `pnpm lint` / `pnpm -r run typecheck` / `pnpm -r run build` — all clean; bundle unchanged at 273.43 KB gzip.
- `pnpm -r run test` — cube-engine unchanged (79 tests, still untouched); apps/web **104 tests** (up from 90), coverage **99.3% lines / 96.72% branches**.
- Pushed as commit `44210e7`; confirmed both GitHub Actions jobs (`ci` and `cube-engine-deno`) green on GitHub's own runners (run `30016211941`).

**Result:** one real, user-reachable, high-severity bug found and fixed with verified regression coverage; one real maintainability gap (silent-drift risk between the engine's and renderer's rotation tables) closed with a verified drift guard; three dead exports removed; one testing gap (ThemeContext) closed. Phase 2 is now genuinely more production-ready than when it was first reported complete — this is exactly the value of doing the audit before moving on rather than after.

**Handoff note for next session:** if this conversation continues, no action needed — pick up at Phase 3 once approved. If resuming in a **new** conversation, use the Resume Prompt below.

### Session 5 — 2026-07-24 — Phase 2 stabilization pass (pre-Phase-3)

**Owner asked for a final Phase 2 stabilization pass before Phase 3**: re-evaluate the deferred Vite/Vitest security upgrade, complete the deferred p95 frame-time/heap-snapshot validation as far as possible, re-verify the Session 4 audit fixes are genuinely in place, and run a full final gate check.

**1. Re-verified Session 4's audit fixes are real, not just documented:** read `cubeStore.ts` (confirmed `reset()` no longer resets `nextSeq`, with the explanatory comment in place), grepped for `faceOf`/`rowOf`/`colOf` (confirmed file-private, zero external references), confirmed the `cubeStore.test.ts` regression test, the `sceneAssertion.test.tsx` integration regression test, and the `cubeGeometry.test.ts` "drift guard" describe block all exist and pass. Ran the full suite before touching anything: 79 + 104 = 183 tests green, coverage matching Session 4's reported figures exactly. Nothing needed fixing here — Session 4's work held up.

**2. Vite/Vitest upgrade — investigated, then performed a targeted (not latest-latest) upgrade:**

- All 5 `pnpm audit` findings from Session 4 (1 critical — Vitest UI arbitrary file read; 1 high — Vite `server.fs.deny` bypass; 3 moderate — esbuild dev-server CORS, Vite path traversal, `launch-editor` NTLMv2) are patched by `vite >= 6.4.3` (which also bundles `esbuild ^0.25.0`, clearing that advisory too) and `vitest >= 3.2.6` — one major step for each package. The absolute latest (`vite@8.1.5`/`vitest@4.1.10`, both live as of this session) would also work but requires pinning Vite as an explicit Vitest peer (`^6||^7||^8`) and raises the Node engine floor to `^20.19.0 || >=22.12.0`, for zero extra security benefit over the targeted fix — deferred as unnecessary risk, not performed.
- Confirmed compatibility before touching anything: `@vitejs/plugin-react`'s existing `^4.3.3` range already resolves a Vite-6-compatible version (no change needed); Vitest 3.2.7 depends on `vite@^5||^6||^7-0`; our coverage config already used the modern `thresholds` syntax (nothing to migrate); CI's `node-version: 20` and local Node 24 both clear Vite 6's engine floor.
- Bumped `apps/web`'s `vite` to `^6.4.3`, and both packages' `vitest`/`@vitest/coverage-v8` to `^3.2.7`. `pnpm install` succeeded cleanly; `pnpm audit` now reports **zero vulnerabilities**.
- **One real regression found and fixed:** `packages/cube-engine`'s `properties.test.ts` (5 synchronous 10,000-iteration loops, ~35-40s each) started failing under Vitest 3 with `Test timed out in 5000ms` — Vitest 3 enforces the default `testTimeout` even across long fully-synchronous blocks that previously starved the timeout's own timer (Vitest 2 never actually preempted them). Fixed with an explicit `testTimeout: 120_000`.
- **A second, separate regression surfaced after that fix:** an unhandled `[vitest-worker]: Timeout calling "onTaskUpdate"` error, still causing a non-zero exit code even though all 79 tests passed. Root-caused via upstream research (`vitest-dev/vitest#8164`, `#6511`): Vitest 3's default `'forks'` pool has a hardcoded 60s RPC heartbeat timeout independent of `testTimeout`, not fixed until `4.0.0-beta.4+`. Worked around by setting `pool: 'threads'` for `cube-engine` only (confirmed its RPC channel isn't affected; `apps/web`'s tests are all fast and needed no change). Both fixes are commented in `packages/cube-engine/vitest.config.ts` and logged in `docs/DECISIONS.md` D-018.
- **Full gate re-run, clean:** `pnpm lint` / `pnpm -r run typecheck` / `pnpm -r run test` (183 tests: 79 cube-engine + 104 apps/web, same coverage as before) / `pnpm -r run build` (274.87 KB gzip, up ~1.4 KB from 273.43 KB — normal build-tool noise, still comfortably under the 450 KB budget) / `pnpm audit` (0 vulnerabilities) — all exit 0.

**3. Completed the deferred p95 frame-time and heap-snapshot validation — real measurements this time, not another "couldn't measure":**

The Browser-pane tool hit the same compositing limitation as Session 3 (`screenshot` timed out: "the Browser pane is not displayed, so the page is not compositing frames"). Rather than stop there, ran the production build (`vite preview`, port 4173) headlessly via an ad-hoc Puppeteer script — kept entirely outside the repo in the session scratchpad, same precedent as the existing ad-hoc Lighthouse CLI usage (`SESSION_HANDOFF.md` §4), not added as a project dependency. Confirmed first that headless Chrome here uses **real GPU-accelerated WebGL** (`ANGLE (Intel, Intel(R) UHD Graphics 620) Direct3D11`, not a SwiftShader software fallback), so the numbers below reflect genuine rendering cost on this machine, not a measurement artifact.

- **p95 frame time, scripted 100-move replay, 4× CPU throttle** (via CDP `Emulation.setCPUThrottlingRate`): measured two ways for robustness — (a) 4× "Scramble" clicks (25 moves each, bursty) and (b) 100 individual moves paced 80ms apart (a faithful single-move-at-a-time replay). Both agree:
  - **Unthrottled:** p50 16.7ms / p95 16.9ms / p99 17ms — essentially locked to a clean 60 fps, including during the move bursts.
  - **4× throttle (the roadmap-specified condition):** p50 16.8ms (still in budget) but **p95 50ms / p99 66.7ms / max 100.6ms — does not clear the ≤16.7ms p95 budget.** The phase-separated breakdown (idle vs. move-dispatch vs. settle) shows steady-state animation frames stay near budget; the spikes cluster at the frames where a move is actually dispatched (store update + animation-queue push), and 4× throttling pushes those over the line. This is consistent with, not contradictory to, the Lighthouse follow-up's conclusion (Session 3) that the JS-side cost is inherent to the pinned Three.js/R3F stack — here it's specifically visible at move-dispatch frames rather than as a one-time bootstrap cost.
  - **This is a real, measured checklist failure, not accepted or fixed here** — item 2 of the owner's ask was to validate, not to optimize dispatch batching (which would be a real code change beyond this pass's scope). Flagged for an explicit owner decision: accept as a documented trade-off (as Lighthouse was), or invest in a follow-up to reduce move-dispatch cost (e.g., batching `dispatchAlg`'s per-move `set()` calls).
- **Heap snapshot, 10 mount/unmount cycles:** no in-app toggle exists to mount/unmount just `<CubeScene>` within one page session (App.tsx always renders it), so used 10 full-page reloads as a proxy — arguably a stronger reset (clears everything, not just the component), forced a real GC via CDP `HeapProfiler.collectGarbage` before each reading to avoid transient-garbage noise, then read `JSHeapUsedSize`/DOM node count via `page.metrics()`. **Result: clean pass.** Heap used ~4.34–4.48 MB flat across all 10 cycles (first-3-cycle average 4.386 MB vs. last-3-cycle average 4.390 MB — 0.003 MB drift, noise-level); DOM node count exactly 130 on every single cycle. No monotonic growth detected — consistent with Session 4's code-review conclusion that Three.js resources are properly disposed.
- Minor incidental finding, not worth its own fix cycle: a `/favicon.ico` 404 (cosmetic only, zero effect on the app or the measurements above).

**4. Final verification (this session, post-upgrade):** `pnpm lint` / `pnpm -r run typecheck` / `pnpm -r run test` (183 tests) / `pnpm -r run build` all exit 0; `pnpm audit` clean; working tree matches exactly the files intentionally touched (`apps/web/package.json`, `packages/cube-engine/package.json`, `packages/cube-engine/vitest.config.ts`, `pnpm-lock.yaml`, plus `docs/DECISIONS.md` and `docs/SESSION_HANDOFF.md`) — confirmed via `git status --short` before writing this entry. No Failure & Rollback Trigger violated; no product code changed; no architecture/API/schema/stack-family changes (Vite/Vitest remain the pinned tools, only their versions moved, which is the same category of routine version-pin update as prior sessions' toolchain bumps, logged in `docs/DECISIONS.md` D-018 per `ARCHITECTURE.md` §13).

**Result:** Vite/Vitest security debt fully resolved (0 vulnerabilities, from 5). Both previously-deferred Phase 2 performance checklist items are now genuinely measured for the first time: heap-snapshot passes cleanly; p95 frame-time is measured and **does not clear its budget under 4× CPU throttle**, a real finding requiring the owner's decision on how to proceed. All four founding documents remain conformed to. Reported to the owner in full; awaiting explicit approval before starting Phase 3.

**Root-cause investigation, same session (owner asked "why," not just "accept or reject" the p95 finding):**

Built a real profiling pipeline rather than guessing: rebuilt the production bundle with `--minify false --sourcemap` (temporary, for readable attribution only — the shipped bundle is unaffected), captured a Chrome DevTools Protocol trace with CPU sampling (`page.tracing.start`, categories including `disabled-by-default-v8.cpu_profiler`) during a 4×-throttled move-dispatch burst, then reconstructed the CPU profile's call tree and resolved every hot function back to its **original source file** via the source map (using the `source-map` npm package) — this was necessary because the app builds to a single non-code-split bundle, so raw URLs alone couldn't distinguish React from Three.js from cube-engine.

- **Finding:** a single function, Three.js's `WebGLRenderList.sort()` (`three.module.js:21254`, called once per frame from `WebGLRenderer.render()`, gated by `renderer.sortObjects`), accounted for **62.3% of all sampled self-time** — by far the largest cost, ahead of React reconciliation (4.7%), React Three Fiber (3.6%), and cube-engine (2.8%) combined.
- **Hypothesis:** every cubie material is fully opaque (no `transparent`/alpha anywhere in `theme/themes.ts`), and for opaque geometry the depth buffer alone resolves correct visibility regardless of draw order — so disabling the sort (`gl.sortObjects = false`, an official, documented Three.js renderer property, set via `<Canvas onCreated>`) looked like a safe, one-line, zero-architectural-complexity win.
- **Implemented and verified against the real gates:** lint/typecheck clean; all 104 `apps/web` tests still passed (nothing exercises `<CubeScene>`'s real `<Canvas>` in the Vitest suite — confirmed via `App.test.tsx`'s explicit `CubeScene` mock and `sceneAssertion.test.tsx` testing `<Cube>` directly, so this was always a manually-verified-only area, consistent with existing project convention).
- **Measured the actual before/after p95 frame time (the real test) — result: a real regression, not an improvement.** Paced 100-single-move replay at 4× throttle: before the change, p50 16.8ms / p95 50ms; after, **p50 33–50ms / p95 66.5ms — measurably worse**, reproduced across two separate runs.
- **Root cause of the regression, found by reading `painterSortStable`'s actual comparator (`three.module.js:21108`):** its third sort key is `material.id`. The sort's real job isn't just correctness-ordering — it groups draw calls by material to minimize expensive WebGL state changes (`useProgram`, uniform re-uploads) between consecutive draws. Our cube has 26 cubies × up to 6 differently-colored face materials; disabling the sort let draw order fall back to scene-graph insertion order, which interleaves materials far more than the sorted order did — trading one profiled cost (the sort call itself) for a larger, more-diffuse one (repeated `setProgram`/`useProgram`/`refreshUniformsCommon`/`refreshUniformsPhysical` calls, all independently confirmed present as hot functions in both the before- and after-fix profiles). This is a real, mechanistically-understood reason, not an unexplained regression.
- **Reverted immediately** on measuring the regression — confirmed via `git diff apps/web/src/scene/CubeScene.tsx` showing zero net change, full gates re-run clean (lint/typecheck/104 tests/build, bundle back to the identical `274.87 KB` gzip / `index-BCoJqIc2.js` hash as before the experiment).
- **Conclusion, with evidence, not just assertion:** the p95 shortfall is a genuine, inherent cost of rendering a 26-distinct-material scene through Three.js's standard immediate-mode WebGL pipeline under CPU throttle — not a one-line renderer-flag fix. A real fix would mean reducing the number of distinct materials/draw calls (e.g., merging cubie geometry into fewer meshes, vertex-color-based theming instead of per-face materials, or instancing), which is genuine architectural surgery to the rendering approach (`Cube.tsx`/`CubieMesh.tsx`'s per-cubie imperative model) — explicitly out of scope for "one or two straightforward optimizations without added complexity." Recommending the owner accept this as a documented trade-off, the same treatment already given to the Lighthouse gap.

**Normal-hardware (unthrottled) performance — both perspectives documented, per owner request:**

Every unthrottled measurement taken this session, across two independent methodologies (a bursty 4×25-move scramble replay, and a realistic 100-single-move replay paced 80ms apart) and multiple separate runs — including one final confirmation run against the exact reverted/committed bundle (`index-BCoJqIc2.js`, hash-verified) — converged tightly:

| Methodology                                               | p50    | p95    | p99    | max    |
| --------------------------------------------------------- | ------ | ------ | ------ | ------ |
| Bursty scramble ×4 (100 moves)                            | 16.7ms | 16.9ms | 17.1ms | 17.3ms |
| Paced 100 single moves (first run)                        | 16.7ms | 16.9ms | 17.0ms | 50ms¹  |
| Paced 100 single moves (final confirmation, current code) | 16.7ms | 17.0ms | 17.3ms | 18.6ms |

¹ single one-off outlier frame; every other frame in that run was ≤17ms.

**On normal (unthrottled) hardware, the app meets its real-world responsiveness goal cleanly: p95 sits right at 16.7–17.0ms — i.e., the app is locked to the display's 60Hz vsync cadence (16.67ms), not bottlenecked by its own computation.** This holds true even during move-dispatch bursts and realistic paced replays, on this test machine's own GPU (Intel UHD Graphics 620 — a modest, several-year-old integrated chip, not a high-end reference device). Since even this hardware handles it without dropping frames, this is strong evidence the "instantly responsive cube" requirement (`VISION.md` §2) is met for the large majority of real user devices today.

For direct comparison, the same paced-100-move measurement under the roadmap's specified 4× CPU throttle (simulating a much weaker/older device than this test machine) consistently showed **p95 ≈ 50ms** across every run (p50 more variable run-to-run, 16.8–49.9ms, but p95/p99/max stable at ~50/66.7/100ms every time) — the real, reproducible shortfall discussed above. The throttled condition exists specifically to stress-test below-normal hardware; the unthrottled numbers are the honest answer to "how does it perform for a typical user today."

**Owner reviewed both perspectives and confirmed this is acceptable** — Phase 2's p95 frame-time checklist item is now closed as an accepted, documented trade-off (same treatment as the Lighthouse gap): real on simulated weak hardware, not present on normal hardware, root-caused to Three.js's own inherent per-material rendering cost, and not fixable without a genuine architectural change to the rendering approach that was explicitly out of scope for this pass.

**Handoff note for next session:** if this conversation continues, no action needed. If resuming in a **new** conversation, use the Resume Prompt below. Phase 2 (including the post-phase audit and this stabilization pass) is now fully closed. The obvious one-line fix for the throttled p95 gap (disable render-list sorting) was tried, measured, found to make things worse, and reverted — don't re-attempt it without also addressing the material-batching loss it causes.

---

## Resume Prompt

Paste this as the first message of a new conversation to continue this project with zero context loss:

```
I'm continuing work on the Cube project at C:\Users\DELL\Cube.

Please read these files in full before doing anything else, in this order:
1. docs/VISION.md
2. docs/ARCHITECTURE.md
3. docs/ROADMAP.md
4. docs/DECISIONS.md
5. docs/SESSION_HANDOFF.md
6. docs/TASKS.md (this file — check the Phase Status Rollup and the latest Session Log entry for exactly where things stand)

Then confirm:
- Current git branch and that it matches TASKS.md's Session Log
- Which phase is marked in-progress or next in the Phase Status Rollup
- The escalation rules in ARCHITECTURE.md §12 (routine decisions are autonomous; stack/API/schema/billing/destructive-migration decisions require asking first)
- Cost safety is a hard requirement: never introduce anything that could bill without explicit confirmation first

Once confirmed, continue from the "Current focus" line in TASKS.md. Work in small increments within the current phase; when the phase is complete, give the full 5-part report (summary, checklist mapping, rollback confirmation, assumptions) and wait for my explicit approval before starting the next phase.
```

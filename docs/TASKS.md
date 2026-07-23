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
- [x] **Phase 2 — 3D Rendering & Camera** — implementation complete; 6 of 7 checklist items independently verified and passing. Lighthouse (≥ 90) measured ~85–90 across 10 runs (local + deployed); investigated (100% of "unused JS" is framework code, not app code) and accepted as an inherent trade-off of the pinned 3D stack + the instant-render product requirement — owner-approved conclusion, not further chased. p95 frame-time and heap-snapshot left **pending manual validation on real hardware** per the owner. A post-phase engineering audit found and fixed one real bug (see Session 4) — see session log below and the owner report
- [ ] Phase 3 — Input System & Keybinds — not started
- [ ] Phase 4 — Timer, Sessions & Offline Persistence — not started
- [ ] Phase 5 — Accounts, Cloud Sync & Server Validation — not started

**Current focus:** Phase 2 (including its post-phase audit fixes) is complete and was reported to the owner; waiting for explicit approval before starting Phase 3.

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

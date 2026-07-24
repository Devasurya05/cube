# SESSION_HANDOFF.md — Engineering Session Continuity

> Companion to `TASKS.md`. This file holds stable-ish facts about how the
> repo is actually set up and run. It does **not** duplicate or override
> `VISION.md` / `ARCHITECTURE.md` / `ROADMAP.md` / `DECISIONS.md` — those
> four remain the binding source of truth for product, technical rules,
> build order, and architectural decisions. This file exists only to catch
> what those four don't cover: session/environment specifics a fresh
> conversation would otherwise waste time rediscovering.
>
> Named `SESSION_HANDOFF.md` rather than `ARCHITECTURE.md` specifically to
> avoid colliding with `docs/ARCHITECTURE.md`, which is protected and must
> not be rewritten.

---

## 1. AI Startup Checklist

Before writing any code in a new conversation on this project, confirm:

- [ ] Read `docs/VISION.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md` **in full**.
- [ ] Read this file and `docs/TASKS.md` in full.
- [ ] Run `git log --oneline -20` and `git status --short` — cross-check against §5 (Current State) below; if they disagree, trust the repo and update this file first.
- [ ] Confirm no other file/repo access exists beyond `C:\Users\DELL\Cube`.
- [ ] Know the current branch (`main` as of this writing — no other branches exist yet).
- [ ] Know the current phase and focus (see §5 and `docs/TASKS.md`).
- [ ] Re-confirm the escalation rules in `ARCHITECTURE.md` §12 before making any stack/API/schema/billing decision.

## 2. Overview

Browser-based Rubik's Cube practice/competitive platform. See `VISION.md` for product intent, `ARCHITECTURE.md` for the full technical constitution. Development proceeds phase-by-phase per `ROADMAP.md`; each phase requires the owner's explicit approval before the next begins.

## 3. Tech Stack — as actually installed (Phase 0–4)

Pinned stack is `ARCHITECTURE.md` §1. Versions actually resolved by `pnpm install` in this session (`pnpm-lock.yaml` is authoritative if this drifts):

| Package                        | Resolved version                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| pnpm (packageManager)          | 9.15.9                                                                                |
| typescript                     | 5.9.3                                                                                 |
| eslint                         | 9.39.5                                                                                |
| typescript-eslint              | 8.65.0                                                                                |
| prettier                       | 3.9.6                                                                                 |
| husky                          | 9.1.7                                                                                 |
| lint-staged                    | 15.5.2                                                                                |
| vite (apps/web)                | 6.4.3 (bumped from 5.4.21 in the Phase 2 stabilization pass — D-018)                  |
| vitest                         | 3.2.7 (bumped from 2.1.9, same pass — D-018)                                          |
| react / react-dom              | ^18.3.1                                                                               |
| @vitest/coverage-v8            | ^3.2.7 (both packages, bumped alongside vitest — D-018)                               |
| @types/node (cube-engine only) | ^22.9.0                                                                               |
| three                          | 0.165.0 (see note below — not latest)                                                 |
| @react-three/fiber             | ^8 (8.18.0) — React-18-compatible major, not latest (v9 requires React 19)            |
| @react-three/drei              | ^9 (9.122.0) — matches fiber v8                                                       |
| zustand                        | ^5.0.14                                                                               |
| @react-three/test-renderer     | 8.2.4, dev-only (`docs/DECISIONS.md` D-017)                                           |
| zod (apps/web, Phase 3)        | ^4.4.3 — pre-approved runtime dep (`ARCHITECTURE.md` §1.2), first actual use          |
| @playwright/test (apps/web)    | ^1.61.1, dev-only — pre-approved in the pinned stack (`ARCHITECTURE.md` §1)           |
| idb (apps/web, Phase 4)        | ^8.0.3 — pre-approved runtime dep (`ARCHITECTURE.md` §1.2), first actual use          |
| fake-indexeddb (apps/web)      | ^6.2.5, dev-only — pre-approved (`ARCHITECTURE.md` §1.2), jsdom has no real IndexedDB |
| vite-plugin-pwa (apps/web)     | ^1.3.0, dev-only — pre-approved at Phase 4 (`ARCHITECTURE.md` §6)                     |

Newer majors of most dev tools were available at install time (pnpm itself has a v11 out) but were **not** taken — `ARCHITECTURE.md` §1 pins majors/behavior, not an obligation to chase latest. Don't bump majors without a reason tied to an actual need.

**Lighthouse CLI version note (Phase 4):** the version `npx lighthouse` resolves to in this sandbox (13.4.1, matching what earlier sessions already used for performance-only checks) has fully removed the PWA audit category and its individual audits (`installable-manifest`, `service-worker`, `maskable-icon`) — not just excluded from a category, genuinely gone (`--only-audits` for them silently no-ops). This wasn't discovered until Phase 4 because Phase 2/3 never had a PWA to check. Verifying the ROADMAP Phase 4 "Lighthouse PWA installability" checklist item required pinning `npx lighthouse@11` ad hoc for that one check (not a project dependency, not wired into anything — same "ad hoc, not part of the repo" treatment as the existing Lighthouse performance workflow below). Revisit if a future session needs this again — check whether a current Lighthouse version has restored PWA auditing before assuming `@11` is still necessary.

**`@react-three/fiber`/`@react-three/drei` version note (Phase 2):** the latest majors (fiber v9, drei v10) require React 19; since React is pinned to 18 (`ARCHITECTURE.md` §1), the `^8`/`^9` majors were installed instead — these are React-18-compatible and still actively maintained (fiber 8.18.0 published 2026-07-08). Do not bump these to the latest major without also revisiting the React 18 pin (a §12 stack decision).

**`three` version note (Phase 2):** installed at `0.165.0`, not the latest (`0.185.1` at the time). The latest `three` triggers a `THREE.Clock` deprecation warning inside `@react-three/fiber@8.x`'s internal render loop (fiber v8 wasn't built against three's newest internals) — harmless functionally, but it violates the "no console warnings" Definition of Done, and only appears under Vitest/`@react-three/test-renderer` (not in the real browser, confirmed via the dev server — see `docs/TASKS.md` Session 3). `0.165.0` doesn't trigger it. Revisit this pairing if `@react-three/fiber` ever moves past v8.

**Deno** (Phase 1): not an npm dependency — installed locally via the official installer to `C:\Users\DELL\.deno\bin\deno.exe` (outside the repo, used only to test `deno_test.ts` before pushing). CI installs its own copy via `denoland/setup-deno@v2`, independent of this. Currently `deno 2.9.3`.

## 4. Environment & Configuration

| Name                                                                   | Purpose                                            | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Where                                   |
| ---------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| GitHub repo                                                            | Remote origin                                      | `https://github.com/Devasurya05/cube` (public)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `git remote -v`                         |
| Cloudflare Pages URL                                                   | Live deployed placeholder                          | `https://cube-4ta.pages.dev`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Cloudflare dashboard (user's account)   |
| Branch protection                                                      | Required status check on `main`                    | Enabled by the user via GitHub Settings → Branches                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | GitHub repo settings                    |
| Git credential helper                                                  | Used for `git push` auth                           | `manager` (Git Credential Manager, Windows) — already cached, no interactive login needed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `git config credential.helper`          |
| Local `pnpm` shim                                                      | Workaround only                                    | `C:\Users\DELL\bin\pnpm` — a one-line script forwarding to `corepack pnpm "$@"`. Needed because `corepack enable` fails in this sandbox (no write access to `C:\Program Files\nodejs`), so a bare `pnpm` command isn't otherwise on PATH here. **Not part of the repo** — lives outside it in the user's personal bin dir (already on PATH). CI does not need this; `pnpm/action-setup` handles it properly on GitHub's runners.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Outside repo, local machine only        |
| Nested `pnpm` calls fail locally (Phase 2 finding)                     | Workaround needed                                  | The `pnpm` shim above is a POSIX shell script — it works when _you_ invoke `pnpm` from bash, but when an npm-lifecycle script spawns `pnpm` as a **child process** (e.g. root `"typecheck": "pnpm -r run typecheck"` calling `pnpm` again internally), that child spawn goes through `cmd.exe`, which cannot execute a shebang script → `'pnpm' is not recognized`. Workaround (matches Session 1/2 precedent): run the direct form locally, e.g. `pnpm -r run typecheck` / `pnpm -r run test` / `pnpm -r run build`, instead of the root `pnpm typecheck`/`pnpm test`/`pnpm build` aliases. **CI is unaffected** (`pnpm/action-setup` puts a real binary on PATH, so nested calls work there). The one place this bit us for real: the root `"prepare"` script (which npm/pnpm _does_ run via this nested mechanism on every `pnpm install`) — fixed by having `prepare` call `tsc` directly (see below) instead of `pnpm --filter cube-engine run build`. | Outside repo, local machine only        |
| Local Lighthouse CLI                                                   | Ad-hoc perf checks                                 | `npx lighthouse <url> --chrome-flags="--headless --no-sandbox" --preset=desktop --only-categories=performance` works in this sandbox (Lighthouse 13.4.1, resolved on demand — not a repo dependency). Chrome teardown sometimes throws after the JSON is already written; the output file is still valid. Not wired into CI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Ad-hoc, not part of the repo            |
| No secrets exist yet                                                   | —                                                  | Phase 5 (Supabase) will introduce the first real secrets (anon key is public/client-side by design per `ARCHITECTURE.md` §11; no server secret should ever land in the repo or client bundle)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | N/A until Phase 5                       |
| Vitest 3 `cube-engine` test-runner quirks (Phase 2 stabilization pass) | Two config knobs needed after the Vite/Vitest bump | `packages/cube-engine/vitest.config.ts` sets `testTimeout: 120_000` (Vitest 3 enforces the 5s default even across `properties.test.ts`'s fully-synchronous ~35-40s-per-test loops, which previously blocked the event loop long enough that the timeout race never got a chance to fire) and `pool: 'threads'` (Vitest 3's default `'forks'` pool has an open upstream bug — `vitest-dev/vitest#8164`, fixed only in 4.0.0-beta.4+ — where its RPC channel hardcodes a 60s timeout independent of `testTimeout` and throws a spurious fatal error once a file's total synchronous runtime exceeds it, which ours does at ~180s). Both are commented in place. See `docs/DECISIONS.md` D-018. `apps/web` needed neither change — its tests are all fast.                                                                                                                                                                                                     | `packages/cube-engine/vitest.config.ts` |
| Playwright runs serially (Phase 4 finding)                             | `fullyParallel: false` / `workers: 1`              | Every `e2e/**` spec drives a real WebGL/R3F scene. Running the default 4 parallel workers produced real, load-induced failures on this machine — the app not finishing its first render within a test's own timeout, not a logic bug (reproduced, then fixed by serializing; confirmed stable across 5 consecutive full-suite runs afterward). The whole suite still finishes in well under a minute serially. If a future session has reason to believe this machine's constraint doesn't apply elsewhere (e.g. a beefier CI runner), it's safe to experiment with raising `workers` again — just verify stability the same way (several consecutive full-suite runs, not one green run).                                                                                                                                                                                                                                                                  | `apps/web/playwright.config.ts`         |
| `apps/web/dev-dist/`                                                   | Build artifact, gitignored (Phase 4)               | `vite-plugin-pwa`'s `devOptions.enabled: true` (so `vite dev` also registers a dev-mode service worker, used by `e2e/offline.spec.ts`) writes scratch files here on each `vite dev` run. Added to the root `.gitignore` alongside `dist` — and to `eslint.config.js`'s own `ignores` too (a separate list from `.gitignore`; missed on the first pass, caught by a plain re-run of `pnpm lint` after an E2E run had regenerated the directory — its generated code trips `no-undef` on service-worker globals like `self`/`Request`/`FetchEvent`).                                                                                                                                                                                                                                                                                                                                                                                                          | `.gitignore`, `eslint.config.js`        |

## 5. Folder Structure (as of Phase 4 completion)

```
/
├── docs/
│   ├── VISION.md            # product vision — source of truth, don't touch casually
│   ├── ARCHITECTURE.md      # technical constitution — binding, don't touch casually
│   ├── ROADMAP.md           # phase-by-phase build order + checklists
│   ├── DECISIONS.md         # append-only architectural decision log (D-001..D-018 so far)
│   ├── SESSION_HANDOFF.md   # this file
│   └── TASKS.md             # phase status rollup + session log + resume prompt
├── apps/web/                # React 18 + Vite SPA — timer/sessions/persistence as of Phase 4
│   ├── package.json         # now also depends on idb (runtime); fake-indexeddb, vite-plugin-pwa (dev)
│   ├── tsconfig.json        # extends ../../tsconfig.base.json, adds DOM lib + jsx; includes e2e/ + playwright.config.ts
│   ├── vite.config.ts       # vitest config lives here too (test.environment: jsdom; coverage thresholds 80% lines/branches); PLUS the VitePWA(...) plugin (Phase 4: manifest, precache, devOptions.enabled)
│   ├── vitest.setup.ts      # jest-dom matchers; IS_REACT_ACT_ENVIRONMENT; global RTL afterEach(cleanup); fake-indexeddb/auto (Phase 4)
│   ├── playwright.config.ts # E2E config: dev server on a dedicated port (5183); fullyParallel:false/workers:1 (Phase 4 — see §4)
│   ├── README.md            # input system + keymap table + settings panel + E2E + testing notes (Phase 3), timer/sessions/persistence/PWA (Phase 4)
│   ├── index.html           # now has a theme-color meta tag + favicon link (Phase 4)
│   ├── public/               # Phase 4: icon-192.png / icon-512.png (hand-generated, flat 3x3-grid glyph)
│   ├── e2e/
│   │   ├── smoke.spec.ts    # ROADMAP Phase 3 smoke suite: scramble (scripted alg) -> keyboard solve (inverse) -> solved
│   │   ├── timer.spec.ts    # Phase 4: real keyboard timing proves the 300ms arm threshold + Space/Enter/Escape-stop + move-keys-never-stop
│   │   └── offline.spec.ts  # Phase 4: full offline scramble->solve->stats flow against real IndexedDB, survives a reload
│   └── src/
│       ├── main.tsx, App.tsx, App.test.tsx   # React root mount + top-level composition (wires keyboard/gamepad/timer input; runs attemptRecovery then sessionStore.initialize() on mount — Phase 4)
│       ├── App.css
│       ├── store/
│       │   ├── cubeStore.ts, cubeStore.test.ts         # Zustand: cubeState + append-only moveLog for animation
│       │   └── settingsStore.ts, settingsStore.test.ts # reduced-motion + inspectionEnabled (Phase 4, both now persisted to localStorage, Zod-validated/versioned) + inputSuppressed (runtime-only, Phase 4 timer sets it)
│       ├── theme/
│       │   ├── types.ts              # CubeTheme
│       │   ├── themes.ts, themes.test.ts   # default / colorblind-safe (Okabe-Ito) / high-contrast
│       │   └── ThemeContext.tsx      # the one sanctioned use of React Context (ARCHITECTURE §1)
│       ├── scene/
│       │   ├── cubeGeometry.ts, cubeGeometry.test.ts   # facelet-string -> 26 cubies; move axis/sign/layer + turn angle; exports faceGrid()/rotateAboutAxis() (shared with resolveSwipe.ts)
│       │   ├── useTurnAnimation.ts   # consumes moveLog; displayState + activeLayer + a ref-mutated angle
│       │   ├── CubieMesh.tsx         # shared geometry + per-theme material cache; onStickerPointerDown callback prop
│       │   ├── Cube.tsx              # imperative per-frame position/rotation; pure store observer; forwards sticker pointer events
│       │   ├── CubeScene.tsx         # Canvas, lighting, procedural Stars, OrbitControls; onStickerMove callback prop
│       │   ├── useStickerSwipeGesture.ts # R3F useThree()-dependent gesture state machine — calls onMove prop, never dispatchMove itself; gestures keyed by pointerId
│       │   ├── useStickerSwipeGesture.test.ts # unit tests for the pure pointerId-isolation functions (tryStartGesture/recordGestureMove/endGestureTracking)
│       │   ├── purity.test.ts        # grep-proof: scene/** never calls applyMove/applyAlg/store setters (auto-covers every new scene/ file)
│       │   └── sceneAssertion.test.tsx  # @react-three/test-renderer: mounts real <Cube>, asserts scene matches serialize() for all 27 moves + 20 random scrambles + reduced-motion + rapid-fire
│       ├── input/                    # every move source lives here, never in scene/
│       │   ├── moveIds.ts, keymap.ts, keybindStore.ts     # move<->notation-string; default keymap + Zod schema; live bindings store (localStorage-persisted); Phase 4: isValidKeyToken now rejects Space (reserved for the timer)
│       │   ├── useKeyboardInput.ts   # keydown dispatcher: ignores key-repeat/text-input-focus/inputSuppressed; exports isTextInputFocused for timer/useTimerKeys.ts to reuse (Phase 4)
│       │   ├── KeybindEditor.tsx     # rebind UI with inline conflict rejection + JSON import/export
│       │   ├── resolveSwipe.ts       # pure sticker-swipe -> Move resolution (exhaustively unit-tested)
│       │   ├── gamepadBindings.ts, useGamepadInput.ts     # default button->move map; rAF poll only while a gamepad is connected
│       │   └── *.test.ts
│       ├── timer/                    # Phase 4: WCA-style timer (ARCHITECTURE §8) — see apps/web/README.md for full detail
│       │   ├── timerPhase.ts, timerPhase.test.ts         # pure phase reducer: idle/inspecting/armed/running/stopped
│       │   ├── inspectionPenalty.ts, inspectionPenalty.test.ts # pure: 15s inspection, >15s +2, >17s DNF
│       │   ├── timerStore.ts, timerStore.test.ts         # orchestrates the reducer + a real clock; builds/persists the SolveAttempt event log
│       │   ├── useTimerKeys.ts, useTimerKeys.test.ts     # Space-hold-300ms arm/release/stop keyboard hook, independent of inputSuppressed
│       │   ├── timerDisplay.ts, timerDisplay.test.ts     # pure countdown/elapsed/result-announcement display math
│       │   ├── Timer.tsx, Timer.test.tsx                 # the timer UI, ticked via requestAnimationFrame
│       │   └── attemptRecovery.ts, attemptRecovery.test.ts # finalizes a reload-interrupted attempt as ATTEMPT_ABORTED on startup
│       ├── stats/
│       │   └── stats.ts, stats.test.ts   # Phase 4: pure WCA stats — single/mean/Ao5/Ao12/personal bests
│       ├── sessions/                 # Phase 4
│       │   ├── sessionStore.ts, sessionStore.test.ts     # create/switch/archive sessions, backed by persistence/
│       │   └── SessionPanel.tsx, SessionPanel.test.tsx   # session controls + live stats grid + results history
│       ├── persistence/              # Phase 4: the only place `idb` is imported
│       │   ├── db.ts, db.test.ts             # idb schema (sessions + attempts stores), versioned v1->v2, upgrade path proven with fake-indexeddb
│       │   ├── attemptsRepo.ts, attemptsRepo.test.ts
│       │   └── sessionsRepo.ts, sessionsRepo.test.ts
│       ├── settings/
│       │   └── SettingsPanel.tsx     # Scramble/Reset/theme/reduced-motion/15s-inspection toggle + collapsible KeybindEditor; Scramble/Reset disabled mid-attempt (Phase 4)
│       └── status/
│           └── SolvedAnnouncer.tsx   # visually-hidden aria-live region; also the Playwright smoke suite's assertion target
├── packages/cube-engine/    # pure logic package — fully implemented as of Phase 1, untouched through Phase 4
│   ├── package.json         # "dependencies": {} — MUST stay empty per ARCHITECTURE §1.2
│   ├── tsconfig.json        # extends ../../tsconfig.base.json, OVERRIDES to NodeNext module resolution (Deno compat — see §6)
│   ├── tsconfig.build.json  # emits real dist/ output (declaration: true)
│   ├── vitest.config.ts     # environment: node; coverage thresholds (90% lines/branches); testTimeout/pool overrides — see D-018
│   ├── README.md            # full index tables + geometry derivation (ARCHITECTURE §3.2 requirement)
│   ├── deno_test.ts         # Deno compat smoke test, run against built dist/ in CI
│   └── src/
│       ├── index.ts                    # public API barrel — exact §3.4 surface
│       ├── types.ts, errors.ts         # CubeState/Move/etc.; InvalidAlgError/InvalidStateError
│       ├── geometry.ts, faceGrid.ts, slots.ts   # single source of truth for cube geometry
│       ├── state.ts, facelet.ts        # createSolvedState/isSolved/cloneState; serialize/deserialize
│       ├── moveTables.ts, moves.ts     # move application (facelet-permutation strategy, see README §7)
│       ├── alg.ts                      # parseAlg/formatAlg
│       ├── prng.ts, scramble.ts, caseData.json   # seeded scrambling, bundled OLL/PLL cases
│       ├── events.ts, validateAttempt.ts         # SolveAttempt event log + replay validation
│       └── *.test.ts                   # 14 test files, 79 tests incl. a 10k-iteration property suite
├── .github/workflows/ci.yml # jobs: `ci` (lint/typecheck/test/build), `e2e` (Playwright), `cube-engine-deno` (Deno smoke test) — all parallel
├── .husky/pre-commit        # runs `pnpm exec lint-staged`
├── eslint.config.js         # flat config; cube-engine -> apps/web import ban, PLUS apps/web/src/scene/** -> no importing applyMove/applyAlg from cube-engine (scene/**/*.test.* exempted)
├── .lintstagedrc.json
├── .prettierrc.json / .prettierignore
├── .gitignore                # now also ignores apps/web/dev-dist (Phase 4 dev-mode PWA build artifact) alongside Playwright's local test-results/playwright-report/blob-report
├── package.json              # workspace root; scripts: lint/typecheck/test/build/prepare — prepare now also runs `tsc -p packages/cube-engine/tsconfig.build.json` directly (not via nested pnpm — see §4)
├── .claude/launch.json       # dev-server preview config (vite.CMD run directly with an absolute root arg — see §4 pnpm/vite notes)
├── pnpm-workspace.yaml       # packages: apps/*, packages/*
├── tsconfig.base.json        # shared strict compiler options (Bundler resolution — cube-engine overrides this)
└── pnpm-lock.yaml
```

## 6. Data Contracts / Database Schema

`CubeState`, the move grammar, and the event schema (`ARCHITECTURE.md` §3–§4) are implemented as of Phase 1 — see `packages/cube-engine/src/index.ts` for the exported surface and `packages/cube-engine/README.md` for the full index tables (corner/edge/center numbering, facelet layout, move rotation conventions). A server-side (Postgres) database schema doesn't exist until Phase 5 (Supabase).

**Client-side IndexedDB schema (Phase 4)**, `apps/web/src/persistence/db.ts` — database `cube-db`, currently version 2:

- `sessions` store (keyPath `id`): `{ id, name, createdAt, archived }`.
- `attempts` store (keyPath `id`), indexed by `sessionId` (v1) and `createdAt` (v2 — added specifically to prove a real upgrade path, `db.test.ts`): `{ id, sessionId, events: AnyAttemptEvent[], createdAt, status: 'in-progress' | 'completed' | 'aborted', timeMs, penalty: 'OK' | '+2' | 'DNF', resultMs }`. `events` is exactly a `SolveAttempt`'s event log per `ARCHITECTURE.md` §4.1 — the rest is apps/web-owned metadata cached at finalize time so stats never re-replay every event log on every render.

Bumping this version again (a genuinely additive change, e.g. a new index) doesn't need escalation per `ARCHITECTURE.md` §12 item 3; reshaping the existing fields non-additively would.

Note: `packages/cube-engine/tsconfig.json` overrides the workspace default module resolution (`Bundler`) to `NodeNext`, specifically for this package, so relative imports need explicit `.js` extensions and the bundled JSON dataset needs `with { type: 'json' }`. This is required for the package to run unmodified under Deno/strict ESM (ahead of Phase 5) and is _not_ something to "clean up" back to extensionless imports.

## 7. Standing Rules (stated by the user, this project)

- Read all four founding docs in full before writing code; follow them exactly; don't modify the architecture unless absolutely necessary.
- Treat each roadmap phase as self-contained; work in small, logical increments within a phase rather than doing everything in one shot.
- Do not implement functionality from future phases or any NEXT/LATER-tagged feature (`VISION.md` §3).
- Escalate per `ARCHITECTURE.md` §12 — routine engineering decisions are autonomous; stack/API/schema/billing/destructive-migration decisions are not.
- **Cost safety is a hard requirement, explicitly restated by the user beyond what §12 already covers**: never any accidental billing risk. In practice this means: never enter payment details anywhere (already a hard rule on the assistant regardless), never add a paid tier or new external service without asking first, stick to the approved free-tier services list.
- At the **end of each phase**: summarize what was implemented, explain how every Success Checklist item was satisfied, confirm no Failure & Rollback Trigger was violated, list assumptions made, and **wait for explicit owner approval before starting the next phase**.
- Proactively maintain this handoff pair (`SESSION_HANDOFF.md` + `TASKS.md`) as context grows, so a fresh conversation can resume with zero loss — update it at phase boundaries and other natural checkpoints, and stop at a clean point with a resume prompt (in `TASKS.md`) rather than risk running out of context mid-task.

## 8. Current State & Current Focus

- **Branch:** `main`. Sessions 6–9's changes (Phase 3 implementation/audit/stabilization, Phase 4 implementation) are committed locally but not yet pushed to `origin/main` — push is the owner's call, not done automatically.
- **Phase 0 (Repository & Toolchain): complete.**
- **Phase 1 (The Cube Engine — pure logic): complete.** All eight Success Checklist items verified — see `TASKS.md` Session 2 for exact verification detail, including two real bugs the property-test suite caught (corner orientation chirality; a reachability-parity check that needed to account for centers once `x`/`y`/`z` are in the grammar) and a Deno/ESM compatibility fix (`packages/cube-engine` now uses `NodeNext` module resolution, not the workspace default).
- **Phase 2 (3D Rendering & Camera): implementation complete and owner-reviewed** — see `TASKS.md` Session 3 for full verification detail. Scene, theming, animation queue, orbit camera, and the temporary dev panel are all implemented and tested. Lighthouse desktop performance (≥ 90 budget) measured ~85–90 across 10 runs (local + deployed); investigated per the owner's request and traced to framework code (three.js/React/R3F — 100% of flagged "unused JS," 0% app code) rather than anything fixable in this app; accepted as an inherent stack trade-off, not chased further.
- **Post-Phase-2 audit (Session 4):** owner requested a read-only production-readiness audit before Phase 3. Found and fixed one real, high-severity bug (`reset()` silently broke animation for subsequently-dispatched moves — see `TASKS.md` Session 4 for the full root cause and fix), added a drift guard preventing the renderer's independently-derived rotation table from silently desyncing from the engine's, removed 3 dead exports, and closed a `ThemeContext` testing gap. apps/web is now at **104 tests, 99.3% lines / 96.72% branches**. `pnpm audit` surfaced 5 dev-toolchain-only vulnerabilities (vite/vitest/esbuild) requiring a major-version bump to patch — deferred that session, resolved in Session 5 below.
- **Phase 2 stabilization pass (Session 5):** re-verified Session 4's audit fixes are genuinely in the codebase (they are). Upgraded Vite (`5.4.21` → `6.4.3`) and Vitest (`2.1.9` → `3.2.7`, both packages) — a targeted, one-major-step fix for all 5 outstanding `pnpm audit` findings rather than chasing the latest majors (`vite@8`/`vitest@4`), which would add real migration risk for no extra security benefit; see `docs/DECISIONS.md` D-018 for the full comparison and the two Vitest-3-specific test-runner quirks (`testTimeout`, `pool: 'threads'`) it required. `pnpm audit` now reports **zero vulnerabilities**. Also completed the two performance-budget items Phase 2 left pending: heap-snapshot across 10 mount/unmount-proxy cycles is genuinely clean (~0 drift); p95 frame time under the roadmap's specified 4× CPU throttle is now **measured and does not clear the ≤16.7ms budget** (p95 ≈ 50ms; unthrottled is a clean 60fps) — a real, un-fabricated result obtained via an ad-hoc headless-Chrome/Puppeteer script (kept outside the repo, same precedent as the existing ad-hoc Lighthouse usage below) using this machine's real GPU (confirmed via `ANGLE (Intel, Intel(R) UHD Graphics 620)`, not a software-rendering fallback). Full detail, including the exact methodology and both the bursty and paced replay measurements, is in `TASKS.md` Session 5. Root-caused via CDP trace + CPU profiling + source-map resolution to Three.js's own per-frame `WebGLRenderList.sort()` (62.3% of sampled self-time) — but the obvious fix (`renderer.sortObjects = false`, since every cubie material is opaque) was implemented, measured, and found to make p95 _worse_ (the sort's real job is grouping draw calls by `material.id` to minimize WebGL state changes across the cube's 26 differently-materialed cubies; removing it scattered draw order and increased `setProgram`/uniform-upload churn instead). Reverted cleanly (confirmed via `git diff` showing zero net change). **On normal (unthrottled) hardware the app is clean and vsync-bound (p95 ~16.7-17ms, essentially the display's 60Hz cadence, not app computation) — the ~50ms p95 shortfall only appears under the roadmap's simulated-weak-hardware 4× CPU throttle condition.** Owner reviewed both perspectives and accepted the throttled gap as a documented trade-off, same treatment as Lighthouse — **Phase 2 is now fully closed.**
- **Phase 3 (Input System & Keybinds) — implementation complete (Session 6), awaiting owner approval.** Keyboard (default keymap covering all 27 v1-grammar moves, key-repeat/text-input/`inputSuppressed` suppression), touch (camera-relative sticker-swipe resolution + OrbitControls disambiguation), and gamepad (button-only, connection-gated polling) input all wired into a real `App.tsx`, replacing the Phase 2 dev panel with a permanent `SettingsPanel` (Scramble/Reset/theme/reduced-motion + a collapsible `KeybindEditor` with inline conflict rejection and Zod-validated JSON import/export). Added a `SolvedAnnouncer` (visually-hidden `aria-live` region — the first real accessibility affordance, VISION.md §2) and the first Playwright E2E smoke suite. apps/web is now at **185 unit/component tests (98.49% lines / 94.32% branches)** plus 1 passing E2E test; `pnpm audit` still reports zero vulnerabilities after adding `zod` and `@playwright/test` (both pre-approved). Bundle grew from 274.87 KB to **295.85 KB gzip**, still comfortably under the 450 KB budget. Full detail, including the one real algorithmic bug the exhaustive swipe-resolution property test caught and fixed, and the one real runtime bug (`useThree()` called outside the Canvas tree) the live browser check caught, is in `TASKS.md` Session 6. **Two Phase 3 checklist items could not be independently, visually verified this session** (Browser-pane compositing limitation, same category as Sessions 3/5's Lighthouse/frame-time gaps) — see `TASKS.md` Session 6 for the honest accounting — flagged for the owner's review rather than claimed as fully verified.
- **Phase 3 read-only audit (Session 7):** owner requested a focused, fix-nothing audit of the Phase 3 work across input architecture, event flow, keybind system, touch, gamepad, accessibility, `localStorage`, duplicate logic, security, and unnecessary complexity. 6 findings, none fixed this session (owner to triage) — full detail in `TASKS.md` Session 7. Highest-priority: `KeybindEditor.tsx`'s 27 rebind buttons lack accessible names (a real accessibility gap, quick fix); the RTL-cleanup workaround is duplicated across 5 test files instead of fixed once in `vitest.setup.ts`. Two findings are about touch/gesture code whose real-browser behavior couldn't be fully verified in Session 6 either (OrbitControls-disable ordering, multi-touch `pointerId` handling) — same root cause as the existing Browser-pane compositing limitation. Security was explicitly checked with no meaningful finding.
- **Phase 3 final stabilization (Session 8):** owner selected 5 of Session 7's 6 findings for a scoped follow-up (explicitly: no multi-touch, no gamepad rebinding, no Phase 4 work). Fixed: `KeybindEditor.tsx`'s 27 rebind buttons now have `aria-label`s naming both the move and its current key; `scene/useStickerSwipeGesture.ts` reworked to track gestures in a `Map<pointerId, GestureState>` (three pure functions, now unit-tested in a new `useStickerSwipeGesture.test.ts`) so a second concurrent touch can never corrupt the first, without adding multi-touch support itself; `keybindStore.ts` now surfaces a dismissible `SettingsPanel` notice when saved keybinds fail to load, instead of silently resetting. Centralized: the RTL-cleanup workaround duplicated across 5 test files is now one `afterEach(cleanup())` in `vitest.setup.ts` (confirmed it also covers `renderHook`, removing the need for manual unmount-tracking too). Investigated, not rewritten: read the actual installed `three-stdlib` `OrbitControls.js` source and confirmed the disable-ordering concern was never a real bug — OrbitControls only mutates the camera from `pointermove` (gated on `enabled`), never from `pointerdown`, so this hook's synchronous `enabled = false` write is provably in effect before any subsequent `pointermove` regardless of listener order. apps/web is now at **201 tests (99.05% lines / 94.5% branches)**, all gates (lint/typecheck/build/test/E2E) clean, bundle **296.10 KB gzip**. Full detail in `TASKS.md` Session 8.
- **Phase 3 (Input System & Keybinds): complete.** Two items remain honestly unverified in this environment (touch-swipe visual matrix, gamepad manual-controller test) — same category as Phase 2's Lighthouse/frame-time gaps, not new; owner approved starting Phase 4 without blocking on either.
- **Phase 4 (Timer, Sessions & Offline Persistence) — implementation complete (Session 9).** WCA-style timer (`timer/`: pure phase reducer + inspection-penalty logic, orchestrated against a real clock, an always-on Space/Enter/Escape keyboard hook independent of `inputSuppressed`), pure WCA statistics (`stats/`), sessions (`sessions/`) and IndexedDB persistence (`persistence/`, `idb`-based, versioned schema with a proven v1→v2 upgrade path) are all implemented, wired into `App.tsx`, and covered by 357 apps/web tests (98.97% lines / 95.25% branches) plus 5 Playwright E2E tests (a real-timing arm/release/stop suite and a full offline scramble-to-persisted-result flow against genuine IndexedDB). One real architecture-document ambiguity was raised to the owner before writing any code (how "any key stops" the timer interacts with keyboard-driven cube solving) rather than resolved by guessing; the owner's answer became the core input-handling rule. Two real cross-cutting bugs found and fixed: touch input never checked `inputSuppressed` at all (a latent Phase 3 gap Phase 4's timer was the first feature to actually depend on), and Space was a valid bindable move key until this session, which would have collided with the timer's new reserved use of it. PWA installability verified via a pinned older Lighthouse CLI (the currently-resolved version has removed the PWA audit category entirely — see §3); a genuine offline repeat-visit was verified by hand against a production build. Bundle **302.69 KB gzip**, `pnpm audit` clean, `cube-engine` untouched. Full detail in `TASKS.md` Session 9.
- **Current focus:** Phase 4 implementation is complete; awaiting explicit owner approval before starting Phase 5 (Accounts, Cloud Sync & Server Validation). See `TASKS.md`'s Resume Prompt for the exact kickoff message if resuming in a new conversation.

## 9. Decisions Log

This project already has a dedicated, binding decisions log: `docs/DECISIONS.md` (append-only, D-001 through D-018 as of the Phase 2 stabilization pass). Don't duplicate it here — add new architectural decisions there, per `ARCHITECTURE.md` §13.

One non-architectural, session-tooling note worth recording here instead (it doesn't change anything binding, so it doesn't warrant a `DECISIONS.md` entry): this handoff pair is named `SESSION_HANDOFF.md`/`TASKS.md` instead of the context-handoff skill's usual default `ARCHITECTURE.md`/`TASKS.md`, specifically to avoid colliding with the project's own protected `ARCHITECTURE.md`.

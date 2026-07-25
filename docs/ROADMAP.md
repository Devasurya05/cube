# ROADMAP.md — Build Order

> Audience: the Lead Engineer (autonomous coding agent). Phases are strictly sequential. A phase is complete only when **every item** in its Success Checklist is objectively verifiable as done (CI green, tests passing, budgets met). Do not start work belonging to a later phase, and do not build anything tagged NEXT/LATER in `VISION.md`.
>
> **Global Definition of Done (applies to every phase):** all CI gates in `ARCHITECTURE.md` §10 pass; no skipped/`.only` tests; coverage thresholds met; docs updated per `ARCHITECTURE.md` §13; no console errors or warnings in the browser during the phase's demo flow.
>
> **Global Rollback Rule:** if a phase-gate check fails and the fix is not evident within one focused work session, revert to the last green commit on `main` and re-approach — never merge a failing gate, never lower a threshold to pass it, never delete a test to pass it.

---

## PHASE 0 — Repository & Toolchain

**Objective:** a pnpm monorepo where an empty engine package and an empty web app build, lint, typecheck, and test in CI.

**Deliverables:** repo layout per `ARCHITECTURE.md` §2; TypeScript strict configs; ESLint flat config (including the `no-restricted-imports` boundary rule) + Prettier + Husky + lint-staged; Vitest wired in both workspaces with one placeholder test each; GitHub Actions workflow running lint → typecheck → test → build on every push/PR; Cloudflare Pages deployment of the placeholder app; `docs/` containing these four documents.

**Success Checklist**

- [ ] `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` all exit 0 from a fresh clone.
- [ ] A deliberate import from `apps/web` inside `packages/cube-engine` fails ESLint (prove once, then remove the test import).
- [ ] A commit with a lint error is rejected by the pre-commit hook.
- [ ] GitHub Actions runs all four gates on a PR and blocks merge on failure.
- [ ] The placeholder app is live on a Cloudflare Pages URL.
- [ ] `cube-engine` `package.json` has zero `dependencies`.

**Failure & Rollback Triggers**

- MUST NOT add Nx, Turborepo, Lerna, changesets, Docker, or any scaffolding beyond the deliverables list.
- MUST NOT create any package other than `cube-engine` or any app other than `web`.
- MUST NOT disable or weaken any TypeScript strict flag to get to green.
- If Cloudflare Pages cannot deploy without a credit card or paid step: stop and escalate (Golden Rule).

---

## PHASE 1 — The Cube Engine (pure logic)

**Objective:** `packages/cube-engine` implements the complete public API of `ARCHITECTURE.md` §3.4 with the §3.2 state model and §3.3 grammar, plus the `SolveAttempt` event types and `validateAttempt` of §4.

**Deliverables:** state model + move tables; parser/formatter; apply/invert; serialize/deserialize with full validation (reject unreachable states via permutation parity, corner-twist, and edge-flip checks); seeded scramble generator (random-move + case scrambles with bundled OLL/PLL/cross dataset); event types; `validateAttempt`; `README.md` with index tables and API docs.

**Success Checklist**

- [ ] All §10 property tests pass, including 10,000-iteration randomized runs (seeded, reproducible).
- [ ] Coverage ≥ 90% lines / ≥ 90% branches (minimum gate), enforced in Vitest config; 95% lines is the long-term target.
- [ ] `serialize(createSolvedState())` equals the exact solved string in `ARCHITECTURE.md` §3.2.
- [ ] Known-answer tests pass: at least 5 hand-verified scramble→state fixtures (e.g., the state after `R U R' U'` matches a manually derived facelet string) and at least 3 published algorithm identities (e.g., the 6× repetition of `R U R' U'` is identity).
- [ ] `parseAlg` accepts `M`/`E`/`S` (docs/DECISIONS.md D-019) and throws typed errors on `Rw`, `u`, empty tokens, and garbage; error messages name the offending token.
- [ ] `validateAttempt` accepts a synthetic valid attempt and rejects each of: non-solved final state, non-monotonic `t`, sub-500 ms solve, malformed move, scramble/seed mismatch — one test per rejection reason.
- [ ] Grep-proof purity: `Date.now`, `performance.now`, `Math.random`, `setTimeout`, `window`, `document`, `process.env` appear nowhere in `packages/cube-engine/src`.
- [ ] The package builds and its test suite also runs under Deno (one CI job) to guarantee Edge Function compatibility ahead of Phase 5.

**Failure & Rollback Triggers**

- MUST NOT add any rendering, DOM, React, persistence, or networking code to this package — if a task seems to need it here, the design is wrong; stop and re-read §3.
- MUST NOT implement wide moves, multi-layer notation, NxN generality, random-state scrambling, or a solver. Slice moves (M E S) were added post-Phase-1 per `docs/DECISIONS.md` D-019 — the exclusion above no longer covers them.
- MUST NOT change the public API surface of §3.4 without escalation; internal helpers stay unexported.
- If any property test reveals a state-model flaw: fix the model now, before Phase 2 — do not paper over it with special cases.

---

## PHASE 2 — 3D Rendering & Camera

**Objective:** the engine's state rendered as the premium cube described in `VISION.md` §2, animating moves per `ARCHITECTURE.md` §5, with orbit camera.

**Deliverables:** R3F scene (cube, lighting, environment per the dark space-like aesthetic); typed `CubeTheme` with the default theme plus one colorblind-safe theme and one high-contrast theme; animation queue with compression and reduced-motion support; orbit camera (drag/touch); a temporary dev panel (buttons for each move + scramble) to drive the cube until Phase 3 replaces it.

**Success Checklist**

- [ ] Dispatching any of the 18 face moves and 9 rotations (x/y/z × plain/'/2) updates logical state instantly and plays the correct visual turn; final sticker layout matches `serialize()` output for 20 randomized spot-checks (automated via a state-to-scene assertion helper).
- [ ] Rapid-fire input test: dispatching 20 moves in 200 ms leaves the rendered cube matching the logical state within 2 s, with no dropped or duplicated turns.
- [ ] Reduced-motion (OS setting and in-app toggle) renders moves with 0 ms animation.
- [ ] p95 frame time ≤ 16.7 ms during the scripted 100-move replay at 4× CPU throttle.
- [ ] Heap snapshot after 10 scene mount/unmount cycles shows no monotonic growth; all Three.js resources verifiably disposed.
- [ ] Initial JS transfer ≤ 450 KB gzip; Lighthouse desktop performance ≥ 90 on the deployed preview.
- [ ] Renderer code contains zero calls to `applyMove`/`applyAlg`/store setters (verified by grep + ESLint restriction on the scene directory).

**Failure & Rollback Triggers**

- MUST NOT put animation progress, tween state, or Three.js objects into the Zustand store.
- MUST NOT introduce physics, post-processing chains, or visual flourishes that break a performance budget — if a budget fails, remove the flourish rather than raising the budget.
- MUST NOT modify `cube-engine` to "help" rendering (e.g., adding partial-rotation states). Engine changes in this phase are a red flag; escalate if one seems necessary.

---

## PHASE 3 — Input System & Keybinds

**Objective:** keyboard, mouse, touch, and gamepad input per `ARCHITECTURE.md` §7, with customizable, conflict-checked, importable/exportable keybinds.

**Deliverables:** default keymap constant (documented in `apps/web/README.md`); keybind editor UI; conflict detection; JSON import/export with Zod validation; touch sticker-swipe + camera-drag disambiguation; lightweight gamepad button-to-move mapping (Gamepad API, reusing the keybind table and conflict/suppression rules); removal of the Phase 2 dev panel; first Playwright smoke suite.

**Success Checklist**

- [ ] Every engine move in the §3.3 grammar is reachable via the default keymap.
- [ ] Assigning an already-used key is rejected inline, naming the conflicting action; saving is impossible while a conflict exists.
- [ ] Exported JSON re-imports to an identical keymap (round-trip test); importing a corrupted file shows an error and changes nothing.
- [ ] Keypresses while a text field is focused never move the cube.
- [ ] Touch: a sticker swipe turns exactly the intended face in the intended direction (manual test matrix across the 6 faces × 2 directions, documented in the PR); background drag orbits without triggering moves.
- [ ] A connected gamepad's mapped buttons apply the correct moves (manual test with an actual or emulated controller, documented in the PR); with no gamepad connected there are no errors and no polling overhead beyond a single connection check.
- [ ] Input-to-logical-state latency ≤ 16 ms (one frame), measured via a performance-mark test.
- [ ] Playwright smoke: load app → scramble → apply scripted inverse via simulated keys → cube reports solved.

**Failure & Rollback Triggers**

- MUST NOT implement modifier-key combos, view-relative bindings, analog-stick camera control, haptics, or per-controller profile management.
- MUST NOT store keybinds anywhere except the versioned `localStorage` schema of §6.
- MUST NOT bind keys during timer inspection in a way that conflicts with Phase 4's Space semantics — the keybind system must expose a suppression hook the timer will use.

---

## PHASE 4 — Timer, Sessions & Offline Persistence

**Objective:** the full solo practice loop — WCA-style timer, session statistics, and offline-first persistence of every attempt as a §4.1 event log.

**Deliverables:** timer per `ARCHITECTURE.md` §8; attempt lifecycle producing complete event logs; stats modules (single/mean/Ao5/Ao12/PBs) with fixture tests; sessions (create/switch/archive); IndexedDB persistence via `idb` (attempts, sessions) and `localStorage` (prefs); PWA service worker precaching the shell; stats UI.

**Success Checklist**

- [ ] Full flow works with DevTools set to Offline: scramble → inspect → solve → time recorded → stats update → reload page → data intact.
- [ ] Ao5/Ao12 match WCA rules against a fixture table including DNF cases (two DNFs → DNF average), penalties (+2 applied to time), and boundary windows.
- [ ] Every completed attempt's stored event log passes `validateAttempt` on read-back; an attempt interrupted by page reload is stored as `ATTEMPT_ABORTED`, never as a phantom result.
- [ ] Inspection penalties auto-apply: 15–17 s → +2; > 17 s → DNF; both covered by tests with a mocked clock.
- [ ] Space-hold-300 ms arm/release-start/any-key-stop verified in Playwright with keyboard timing control.
- [ ] IndexedDB schema has a version and an upgrade path test (fake-indexeddb: write v1 data, open with v2 code, data survives).
- [ ] Lighthouse PWA installability check passes; repeat visit renders with network disabled.

**Failure & Rollback Triggers**

- MUST NOT store attempts as bare final times — the event log is the record; the time is derived.
- MUST NOT edit, rewrite, or compact an event log after `ATTEMPT_CREATED` (undo in practice mode appends inverse moves; timed attempts disable undo entirely).
- MUST NOT introduce any network calls, auth, or sync in this phase.
- If timer accuracy drifts (stopwatch test vs. wall clock > 10 ms over 60 s): stop and fix timing architecture before building stats on top of it.

---

## PHASE 5 — Accounts, Cloud Sync & Server Validation

**Objective:** Supabase-backed auth, cross-device sync, and zero-trust server-side validation per `ARCHITECTURE.md` §4.2 and §6.

**Deliverables:** Supabase project (free tier) with migrations in `supabase/`; email + OAuth auth via Supabase Auth; RLS on every table from creation; sync engine (prefs LWW, attempts append-only merge by UUID, soft deletes); Edge Function `validate-attempt` importing the same `cube-engine` build; `/v1/` path prefix on all endpoints; sync status UI; account deletion (full data purge).

**Success Checklist**

- [ ] Two browsers, one account: a solve on device A appears on device B after sync; a preference change on B wins on A by `updatedAt`.
- [ ] Offline queue: 10 solves recorded offline sync completely and exactly once on reconnect (no duplicates by UUID), verified by an automated test against a local Supabase instance in CI.
- [ ] RLS proof: an authenticated user's direct PostgREST query for another user's rows returns zero rows — covered by an automated test, not a manual check.
- [ ] The Edge Function re-runs `validateAttempt` and the DB marks each synced attempt `verified: true/false` accordingly; a hand-forged log (impossible time, non-solving moves) is stored as `verified: false` and excluded from any PB display.
- [ ] Client and server import the same `cube-engine` version (CI asserts a single version across the workspace).
- [ ] All endpoints live under `/v1/`; anonymous users retain full Phase 4 functionality (no login walls on practice).
- [ ] Zero secrets in the repo or client bundle (CI secret scan); Supabase keys used are the public anon key client-side only.
- [ ] Free-tier audit documented in the PR: projected storage/egress for 1,000 active users stays within Supabase free limits, with the pause-at-limit behavior confirmed.

**Failure & Rollback Triggers**

- MUST NOT write custom auth, session tokens, or password handling — Supabase Auth only.
- MUST NOT create any table without RLS enabled in the same migration.
- MUST NOT trust client-computed times, stats, or `verified` flags — the server recomputes.
- MUST NOT build leaderboards, matchmaking, or the feedback system (NEXT/LATER scope).
- MUST NOT enter any billing-enabled configuration; if a required Supabase feature is paid-only, stop and escalate.
- If sync produces a duplicate or lost solve in testing: freeze sync work, add the failing case as a regression test, and fix before proceeding.

---

## Deferred Backlog (do not start — listed to prevent accidental scope creep)

Random-state scrambles · trainers/tutorials/heatmaps · replay sharing · feedback system · multiplayer (all modes) · BLD/MBLD/OH/FMC modes · cosmetics store · native apps. Each becomes a phase with its own checklist when the owner promotes it.

_(This roadmap is updated by the Lead Engineer only through the process in `ARCHITECTURE.md` §13.)_

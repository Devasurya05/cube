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
- [ ] Phase 2 — 3D Rendering & Camera — not started
- [ ] Phase 3 — Input System & Keybinds — not started
- [ ] Phase 4 — Timer, Sessions & Offline Persistence — not started
- [ ] Phase 5 — Accounts, Cloud Sync & Server Validation — not started

**Current focus:** Phase 1 is complete and was reported to the owner; waiting for explicit approval before starting Phase 2.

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

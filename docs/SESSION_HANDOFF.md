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

## 3. Tech Stack — as actually installed (Phase 0)

Pinned stack is `ARCHITECTURE.md` §1. Versions actually resolved by `pnpm install` in this session (`pnpm-lock.yaml` is authoritative if this drifts):

| Package                        | Resolved version |
| ------------------------------ | ---------------- |
| pnpm (packageManager)          | 9.15.9           |
| typescript                     | 5.9.3            |
| eslint                         | 9.39.5           |
| typescript-eslint              | 8.65.0           |
| prettier                       | 3.9.6            |
| husky                          | 9.1.7            |
| lint-staged                    | 15.5.2           |
| vite (apps/web)                | 5.4.21           |
| vitest                         | 2.1.9            |
| react / react-dom              | ^18.3.1          |
| @vitest/coverage-v8            | ^2.1.4           |
| @types/node (cube-engine only) | ^22.9.0          |

Newer majors of most dev tools were available at install time (pnpm itself has a v11 out) but were **not** taken — `ARCHITECTURE.md` §1 pins majors/behavior, not an obligation to chase latest. Don't bump majors without a reason tied to an actual need.

**Deno** (Phase 1): not an npm dependency — installed locally via the official installer to `C:\Users\DELL\.deno\bin\deno.exe` (outside the repo, used only to test `deno_test.ts` before pushing). CI installs its own copy via `denoland/setup-deno@v2`, independent of this. Currently `deno 2.9.3`.

## 4. Environment & Configuration

| Name                  | Purpose                         | Value                                                                                                                                                                                                                                                                                                                                                                                                                            | Where                                 |
| --------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| GitHub repo           | Remote origin                   | `https://github.com/Devasurya05/cube` (public)                                                                                                                                                                                                                                                                                                                                                                                   | `git remote -v`                       |
| Cloudflare Pages URL  | Live deployed placeholder       | `https://cube-4ta.pages.dev`                                                                                                                                                                                                                                                                                                                                                                                                     | Cloudflare dashboard (user's account) |
| Branch protection     | Required status check on `main` | Enabled by the user via GitHub Settings → Branches                                                                                                                                                                                                                                                                                                                                                                               | GitHub repo settings                  |
| Git credential helper | Used for `git push` auth        | `manager` (Git Credential Manager, Windows) — already cached, no interactive login needed                                                                                                                                                                                                                                                                                                                                        | `git config credential.helper`        |
| Local `pnpm` shim     | Workaround only                 | `C:\Users\DELL\bin\pnpm` — a one-line script forwarding to `corepack pnpm "$@"`. Needed because `corepack enable` fails in this sandbox (no write access to `C:\Program Files\nodejs`), so a bare `pnpm` command isn't otherwise on PATH here. **Not part of the repo** — lives outside it in the user's personal bin dir (already on PATH). CI does not need this; `pnpm/action-setup` handles it properly on GitHub's runners. | Outside repo, local machine only      |
| No secrets exist yet  | —                               | Phase 5 (Supabase) will introduce the first real secrets (anon key is public/client-side by design per `ARCHITECTURE.md` §11; no server secret should ever land in the repo or client bundle)                                                                                                                                                                                                                                    | N/A until Phase 5                     |

## 5. Folder Structure (as of Phase 1 completion)

```
/
├── docs/
│   ├── VISION.md            # product vision — source of truth, don't touch casually
│   ├── ARCHITECTURE.md      # technical constitution — binding, don't touch casually
│   ├── ROADMAP.md           # phase-by-phase build order + checklists
│   ├── DECISIONS.md         # append-only architectural decision log (D-001..D-016 so far)
│   ├── SESSION_HANDOFF.md   # this file
│   └── TASKS.md             # phase status rollup + session log + resume prompt
├── apps/web/                # React 18 + Vite SPA — still a Phase 0 placeholder page (Phase 2 builds the real scene)
│   ├── package.json
│   ├── tsconfig.json        # extends ../../tsconfig.base.json, adds DOM lib + jsx
│   ├── vite.config.ts       # vitest config lives here too (test.environment: jsdom)
│   ├── vitest.setup.ts      # imports @testing-library/jest-dom/vitest
│   ├── index.html
│   └── src/
│       ├── main.tsx         # React root mount
│       ├── App.tsx          # placeholder component
│       └── App.test.tsx     # placeholder RTL test
├── packages/cube-engine/    # pure logic package — fully implemented as of Phase 1
│   ├── package.json         # "dependencies": {} — MUST stay empty per ARCHITECTURE §1.2
│   ├── tsconfig.json        # extends ../../tsconfig.base.json, OVERRIDES to NodeNext module resolution (Deno compat — see §6)
│   ├── tsconfig.build.json  # emits real dist/ output (declaration: true)
│   ├── vitest.config.ts     # environment: node; coverage thresholds (90% lines/branches)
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
├── .github/workflows/ci.yml # jobs: `ci` (lint/typecheck/test/build) + `cube-engine-deno` (Deno smoke test), parallel
├── .husky/pre-commit        # runs `pnpm exec lint-staged`
├── eslint.config.js         # flat config; includes the cube-engine -> apps/web import ban
├── .lintstagedrc.json
├── .prettierrc.json / .prettierignore
├── .gitignore
├── package.json              # workspace root; scripts: lint/typecheck/test/build/prepare
├── pnpm-workspace.yaml       # packages: apps/*, packages/*
├── tsconfig.base.json        # shared strict compiler options (Bundler resolution — cube-engine overrides this)
└── pnpm-lock.yaml
```

## 6. Data Contracts / Database Schema

`CubeState`, the move grammar, and the event schema (`ARCHITECTURE.md` §3–§4) are implemented as of Phase 1 — see `packages/cube-engine/src/index.ts` for the exported surface and `packages/cube-engine/README.md` for the full index tables (corner/edge/center numbering, facelet layout, move rotation conventions). Database schema doesn't exist until Phase 5 (Supabase).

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

- **Branch:** `main`, pushed to `origin/main` (latest commit `0d9618c`).
- **Phase 0 (Repository & Toolchain): complete.**
- **Phase 1 (The Cube Engine — pure logic): complete.** All eight Success Checklist items verified — see `TASKS.md` Session 2 for exact verification detail, including two real bugs the property-test suite caught (corner orientation chirality; a reachability-parity check that needed to account for centers once `x`/`y`/`z` are in the grammar) and a Deno/ESM compatibility fix (`packages/cube-engine` now uses `NodeNext` module resolution, not the workspace default).
- **Current focus:** awaiting the owner's explicit approval to begin Phase 2 (3D Rendering & Camera). Nothing in Phase 2 has been started.

## 9. Decisions Log

This project already has a dedicated, binding decisions log: `docs/DECISIONS.md` (append-only, D-001 through D-016 as of Phase 0). Don't duplicate it here — add new architectural decisions there, per `ARCHITECTURE.md` §13.

One non-architectural, session-tooling note worth recording here instead (it doesn't change anything binding, so it doesn't warrant a `DECISIONS.md` entry): this handoff pair is named `SESSION_HANDOFF.md`/`TASKS.md` instead of the context-handoff skill's usual default `ARCHITECTURE.md`/`TASKS.md`, specifically to avoid colliding with the project's own protected `ARCHITECTURE.md`.

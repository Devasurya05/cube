# ARCHITECTURE.md — Technical Constitution

> Audience: the Lead Engineer (an autonomous coding agent) and future maintainers. Every rule here is binding. Rules use RFC-2119 keywords: **MUST**, **MUST NOT**, **SHOULD**, **MAY**. If a rule here conflicts with code that exists, the rule wins and the code is a bug. If a rule here appears technically infeasible, follow §12 (Escalation) — do not silently reinterpret it.

---

## 1. Pinned Technology Stack (APPROVED — do not re-litigate)

The stack below was approved by the project owner on 2026-07-21. It is a settled decision. The agent MUST NOT propose alternatives, add parallel frameworks, or swap any of these without an approved entry in `DECISIONS.md`.

| Concern                    | Choice                                                                                     | Notes                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Language                   | TypeScript 5.x, `strict: true` everywhere                                                  | `any` is banned except in third-party type shims; each use requires a `// justified-any:` comment |
| Package manager / monorepo | pnpm workspaces                                                                            | No Nx/Turborepo. Two packages do not need a build orchestrator                                    |
| Frontend                   | React 18 + Vite                                                                            | SPA, static build output                                                                          |
| 3D                         | Three.js via @react-three/fiber (+ @react-three/drei where it removes real code)           |                                                                                                   |
| UI state                   | Zustand                                                                                    | No Redux, no MobX, no React Context for app state (Context MAY be used for theming only)          |
| Schema validation          | Zod                                                                                        | All external input (network, storage, imported files) is parsed with Zod at the boundary          |
| Local persistence          | IndexedDB via `idb` (solves, sessions, event logs); `localStorage` (preferences, keybinds) |                                                                                                   |
| Backend                    | Supabase free tier: Postgres, Auth, Edge Functions (Deno/TypeScript)                       | Edge Functions run the same `cube-engine` package for server-side validation                      |
| Hosting                    | Cloudflare Pages (free)                                                                    |                                                                                                   |
| CI                         | GitHub Actions (free for public repos)                                                     |                                                                                                   |
| Unit/integration tests     | Vitest                                                                                     |                                                                                                   |
| E2E tests                  | Playwright                                                                                 |                                                                                                   |
| Lint/format                | ESLint (flat config) + Prettier + Husky + lint-staged                                      |                                                                                                   |

### 1.1 The Golden Rule: free and sustainable

- Every external service MUST have a permanent free tier that **pauses or hard-stops** when limits are reached, or be open-source and self-hostable.
- The agent MUST NOT introduce, configure, or recommend any service that requires a credit card or that can bill automatically without a hard cap.
- Approved services: GitHub, GitHub Actions, Cloudflare Pages, Supabase (free tier), npm registry. Adding any other external service requires owner approval (§12).

### 1.2 Dependency policy

Pre-approved runtime dependencies: `react`, `react-dom`, `three`, `@react-three/fiber`, `@react-three/drei`, `zustand`, `zod`, `idb`, `@supabase/supabase-js`. Pre-approved dev dependencies: the toolchain in the table above plus `@types/*`, `@testing-library/react`, `fake-indexeddb`.

Any other dependency MAY be added only if all of the following hold: the functionality does not already exist in the repo or the platform; it is actively maintained (a release or commit within 12 months); and the agent records a one-line justification in `DECISIONS.md`. A new dependency that adds more than 30 KB gzip to the initial bundle requires owner approval (§12). `packages/cube-engine` MUST have **zero runtime dependencies** — no exceptions.

## 2. Repository Layout

```
/
├── apps/
│   └── web/                 # React SPA (rendering, UI, input, timer, persistence, sync)
├── packages/
│   └── cube-engine/         # Pure logic. Zero runtime deps. No DOM, no React, no Three.js
├── supabase/                # Migrations + Edge Functions (created in Phase 5, not before)
├── docs/                    # VISION.md, ARCHITECTURE.md, ROADMAP.md, DECISIONS.md
└── .github/workflows/
```

- The agent MUST NOT create additional packages, apps, or top-level directories without an approved `DECISIONS.md` entry. Resist the urge to make `packages/shared`, `packages/utils`, or `packages/types` — shared cube-domain types live in `cube-engine`; everything else lives in `apps/web`.
- Import direction is one-way: `apps/web` → `packages/cube-engine`. The engine MUST NOT import from anywhere in `apps/`. Enforce with an ESLint `no-restricted-imports` rule from Phase 0.

## 3. The Cube Engine (`packages/cube-engine`)

The engine is a pure, deterministic, synchronous TypeScript library. It is the single source of truth for cube semantics on both client and server.

### 3.1 Purity rules (MUST)

- Every exported function is pure: same inputs → same outputs, no side effects.
- No `Date.now()`, `performance.now()`, `Math.random()`, `crypto`, timers, I/O, globals, or environment reads anywhere in the package. Randomness enters only as a caller-supplied integer `seed`; time enters only as caller-supplied numbers.
- All state objects are immutable. Functions return new state; they never mutate arguments. All exported types use `readonly` fields and `ReadonlyArray`.
- The package MUST run unmodified in browser, Node (Vitest), and Deno (Supabase Edge Functions). No platform-specific APIs.

### 3.2 State model

`CubeState` is a cubie-level model (not a facelet grid — orientation and permutation must be first-class for future BLD/FMC/heatmap features):

```ts
interface CubeState {
  readonly cp: ReadonlyArray<number>; // corner permutation, length 8
  readonly co: ReadonlyArray<number>; // corner orientation, length 8, values 0–2
  readonly ep: ReadonlyArray<number>; // edge permutation, length 12
  readonly eo: ReadonlyArray<number>; // edge orientation, length 12, values 0–1
  readonly cc: ReadonlyArray<number>; // center permutation, length 6 (supports x/y/z rotations)
}
```

Piece indexing and the facelet serialization order follow the Kociemba convention: faces ordered `U, R, F, D, L, B`; within each face, stickers row-by-row, left-to-right, top-to-bottom. `serialize()` produces the 54-character facelet string (solved cube = `"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"`). Document the full index tables in `packages/cube-engine/README.md`.

### 3.3 Move grammar

```
move     := base suffix?
base     := 'U'|'D'|'L'|'R'|'F'|'B'|'M'|'E'|'S'|'x'|'y'|'z'
suffix   := "'" | '2'
```

- Face moves, slice moves (`M E S`), and whole-cube rotations (`x y z`) are the **entire** grammar (`GRAMMAR_VERSION = 2`, `docs/DECISIONS.md` D-019 — slice moves were added after the initial v1 grammar shipped; `GRAMMAR_VERSION` exists specifically so this kind of extension is unambiguous to consumers). Wide moves (`Rw`), multi-layer notation, and anything specific to cubes larger than 3×3 MUST NOT be implemented — `parseAlg` MUST throw a typed `InvalidAlgError` on them.
- Slice moves follow the standard WCA convention: `M` follows `L`'s rotation direction, `E` follows `D`'s, `S` follows `F`'s. They affect only edges and centers — no corner ever has a zero coordinate on any axis, so corners are structurally untouched by any slice move.
- Keybinds map to **fixed faces** (pressing the R key always turns the physical R face regardless of camera angle). View-relative input is out of scope.

### 3.4 Public API (exact surface — do not add exports without a `DECISIONS.md` entry)

```ts
// state
createSolvedState(): CubeState
isSolved(state: CubeState): boolean            // true iff each face is uniform; any whole-cube orientation counts as solved
serialize(state: CubeState): string            // 54-char facelet string
deserialize(s: string): CubeState              // throws InvalidStateError on malformed/unreachable states
cloneState(state: CubeState): CubeState        // deep, independent copy — for tests asserting non-mutation and for callers needing a defensive snapshot

// moves
parseAlg(s: string): Move[]                    // throws InvalidAlgError
formatAlg(moves: readonly Move[]): string
applyMove(state: CubeState, move: Move): CubeState
applyAlg(state: CubeState, moves: readonly Move[]): CubeState
invertMove(move: Move): Move
invertAlg(moves: readonly Move[]): Move[]

// scrambling (deterministic by seed)
generateScramble(opts: ScrambleOptions): Move[]
// ScrambleOptions = { type: 'random-move', length?: number /* default 25 */, seed: number }
//                 | { type: 'case', caseId: string, seed: number }   // OLL/PLL/cross-solved via bundled dataset

// solve validation (used identically by client UI and Edge Functions)
validateAttempt(attempt: SolveAttempt): ValidationResult
```

- Random-move scrambles MUST NOT contain two consecutive moves on the same face, nor three consecutive moves on the same axis. Same seed → identical scramble, forever (a changed generator is a breaking change requiring a `DECISIONS.md` entry, because stored solves reference seeds).
- Case scrambles work by applying the inverse of a known case algorithm (from a bundled JSON dataset in the package) to a solved state, with seed-driven pre/post AUF where applicable.
- Random-state (true WCA) scrambling is **NEXT** scope. Do not implement, vendor a solver, or abstract for it now.

### 3.5 Undo/redo

Undo/redo is a practice-mode UI feature, not an engine state feature. It is implemented in `apps/web` by appending the **inverse move** as a new event (the event log stays append-only; history is never truncated or rewritten). The engine contributes only `invertMove`/`invertAlg`. During a timed attempt, undo/redo MUST be disabled.

## 4. Event Sourcing — exact scope

The phrase "everything is an event" caused ambiguity in earlier drafts. The binding rule:

**The unit of event sourcing is the `SolveAttempt`.** One attempt = one append-only, immutable event log. Nothing else in the application is event-sourced. Preferences, keybinds, theme, camera position, and UI state are plain state — storing them as event logs is over-engineering and is prohibited.

### 4.1 Event schema (owned by `cube-engine`, shared with the server)

```ts
interface AttemptEvent<T extends string = string, P = unknown> {
  readonly id: string; // UUID v4, client-generated
  readonly type: T;
  readonly t: number; // integer ms since ATTEMPT_CREATED, from a monotonic clock (performance.now-based)
  readonly payload: P;
}
```

Event types (closed set for the current roadmap):

| Type                 | Payload                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `ATTEMPT_CREATED`    | `{ scramble: { alg: string; seed: number; source: 'client' \| 'server' }, engineVersion: string }` |
| `INSPECTION_STARTED` | `{}`                                                                                               |
| `TIMER_STARTED`      | `{}`                                                                                               |
| `MOVE`               | `{ move: string }` (single move in §3.3 grammar)                                                   |
| `TIMER_STOPPED`      | `{}`                                                                                               |
| `PENALTY_APPLIED`    | `{ kind: '+2' \| 'DNF', reason: 'inspection-overrun' \| 'manual' }`                                |
| `ATTEMPT_ABORTED`    | `{}`                                                                                               |

Rules: events are appended in strictly non-decreasing `t` order; an event log is never edited, reordered, or compacted; replaying `MOVE` events over the scrambled state MUST reproduce the final cube state exactly. `validateAttempt` replays the log and checks: scramble parses and matches its seed, moves are grammatical, `t` values are monotonic, the final state satisfies `isSolved`, timer events are well-ordered, and elapsed time ≥ 500 ms (sub-500 ms solves are rejected as implausible).

### 4.2 Zero-trust validation

- The client computes results for display; the **server recomputes them for record**. Supabase Edge Functions import the same `cube-engine` build and run the same `validateAttempt` on the submitted event log. The server result is authoritative.
- For any future ranked/competitive context, scrambles MUST be server-issued (`source: 'server'`) with the seed stored server-side before the attempt begins. For casual synced solves, client-generated scrambles are acceptable and are marked as such.
- The server MUST NOT accept: a bare final time without an event log, an event log whose replay fails validation, or a scramble seed it did not issue (for competitive submissions).

## 5. Rendering Layer (`apps/web`)

- **One-way data flow, no exceptions:** input handlers dispatch actions → the Zustand store applies engine functions to produce new immutable state → R3F components read the store and render. Rendering code MUST NOT call `applyMove`, mutate store state, or write to the event log. The renderer is a pure observer.
- **Logical state leads, animation follows.** Dispatching a move updates `CubeState` synchronously. The animation layer maintains its own queue of pending visual turns and interpolates toward the logical state. Default turn animation: 90 ms, eased (ease-out cubic — fast start, decelerating finish); when >1 turn is queued, animation duration compresses (halves per queued turn beyond the first, floor 30 ms); with `prefers-reduced-motion` or the reduced-motion setting, animation duration is 0 (`docs/DECISIONS.md` D-020 — tuned down from the original 120 ms/linear/compress-beyond-2 during the Session 11 polish pass). Animation state (in-flight rotation angles) lives inside the R3F layer only and never touches the store.
- **No partial states in the engine.** `CubeState` only ever represents settled configurations; a cube mid-turn is a rendering artifact.
- Three.js resources (geometries, materials, textures) MUST be created once and reused; anything created dynamically MUST be disposed. The Phase 2 checklist includes a leak test.
- Visual theming (colors, materials, environment) is data-driven from a typed `CubeTheme` object from day one — this is the entire "cosmetics-ready" architecture. No store, no entitlement system, no payment scaffolding.

## 6. Persistence & Offline-First

- The app MUST be fully functional with no network: scramble, solve, time, stats, keybinds.
- `localStorage` (Zod-validated on read, versioned with a `schemaVersion` field): preferences, keybinds, theme, last session id.
- IndexedDB via `idb` (schema versioned through `idb`'s upgrade mechanism): solves (with full event logs), sessions.
- Sync (Phase 5): preferences use last-write-wins by `updatedAt` timestamp; solves are append-only and merge by UUID (a solve is never edited after creation, so conflicts cannot occur — deletion is a soft-delete flag that syncs like any field). Sync runs on reconnect and on auth; failures retry with exponential backoff and never block the UI.
- A PWA service worker (Vite PWA plugin is a pre-approved dev dep at Phase 4) precaches the app shell so a repeat visit works offline.

## 7. Input & Keybinds

- Default keymap ships in code as a typed constant, designed around hand ergonomics (finger strength, home-row priority, anchor-key placement, hand alternation for common triggers — not letter-matching or a borrowed simulator convention); the exact table and rationale are documented in `apps/web/README.md` (`docs/DECISIONS.md`, the ergonomic-redesign entry).
- Custom keybinds: one key → one action, enforced at edit time (conflict detection MUST reject a binding that would duplicate a key, with a visible message naming the conflicting action).
- Import/export as JSON, Zod-validated on import; invalid files are rejected with a human-readable error and MUST NOT partially apply.
- Keybinds fire on `keydown`, respect no modifier combinations in v1 (single printable keys + Space/arrows only), and are suppressed while any text input is focused.
- Touch/mouse: dragging a sticker continuously rotates its layer 1:1 with the pointer (raycast onto the layer's own rotation plane, not raw 2D screen deltas), committing to the corresponding move past a threshold angle or on a fast flick, or springing back to zero otherwise; drag-on-background orbits the camera; two-finger touch orbits regardless of where either finger lands. Mouse: identical semantics (single-pointer drag behaves exactly like one-finger touch). Full design rationale in `docs/DECISIONS.md`'s Foundation Completion Pass entry.
- Gamepad: a connected controller's buttons/d-pad map to moves through the same binding table as the keyboard (Gamepad API, polled per animation frame). No analog-stick camera control, no haptics, no per-controller profiles in v1 — buttons-to-moves only, reusing the Phase 3 conflict-detection and suppression rules as-is.

## 8. Timer & Statistics

- Timing uses `performance.now()` (monotonic); wall-clock time is recorded only as attempt metadata.
- WCA-style flow: 15 s inspection (optional per setting), +2 for 15–17 s, DNF beyond 17 s; Space held ≥ 300 ms arms the timer, release starts, any key stops.
- Statistics follow WCA conventions: Ao5/Ao12 drop best and worst (DNF counts as worst; two DNFs in a window → average is DNF). All stats are computed in plain TypeScript modules in `apps/web` with unit tests against known fixtures — not in components.

## 9. "Future-proof" — the exact obligations

"The architecture must support X without major rewrites" means, precisely:

1. The engine exposes permutation/orientation state (§3.2), enabling trainers, heatmaps, and BLD tooling to be built **on top of** the public API.
2. Solve attempts are complete, replayable event logs (§4), enabling replays, spectating, and multiplayer sync as consumers of the same format.
3. Rendering is a pure observer (§5), so an alternative view (2D net, blindfold mask) is a new consumer, not a rewrite.
4. Backend HTTP endpoints are versioned under `/v1/` from their first deployment in Phase 5 (not before — there is no API until there is a backend).
5. Theming is data-driven (§5).

That is the entire obligation. The agent MUST NOT build plugin registries, dependency-injection frameworks, abstract factories, event buses beyond the attempt log, or speculative interfaces for NEXT/LATER features. Supporting a future feature means _not blocking it_, never _partially building it_.

## 10. Quality Gates (enforced in CI from Phase 0)

Every PR must pass, in order: `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build`. A failing gate blocks merge. Additional binding thresholds:

- Coverage: `cube-engine` minimum gate ≥ 90% lines / ≥ 90% branches, with 95% lines as the long-term target (this package is the shared client/server source of truth, so it warrants the higher bar even though it isn't the hard minimum); `apps/web` non-component logic (stats, persistence, sync, keybinds) ≥ 80% lines. Coverage is enforced by Vitest config, not by convention.
- Engine property tests (Vitest) MUST include at minimum: `applyMove` then its inverse is identity; any move applied 4× is identity (2× for half-turns); `deserialize(serialize(s))` equals `s`; scrambles are deterministic by seed; scrambles never violate the §3.4 adjacency rules; `applyAlg(scramble)` on solved never yields a solved cube for length ≥ 2; `applyMove`/`applyAlg` never mutate their input state, verified by comparing a `cloneState` snapshot taken before the call against the original argument afterward.
- Every bug fix MUST add a regression test that fails before the fix and passes after.
- E2E (Playwright, from Phase 3 on): a smoke suite covering scramble → keyboard solve (scripted inverse) → timer stop → stat appears.

### 10.1 Performance budget (measured, not aspirational)

| Metric                                                        | Budget                   | How measured (in CI where marked ⚙)                     |
| ------------------------------------------------------------- | ------------------------ | ------------------------------------------------------- |
| Initial JS transfer                                           | ≤ 450 KB gzip            | ⚙ size check on `dist/` after build                     |
| Lighthouse performance (desktop preset)                       | ≥ 90                     | ⚙ Lighthouse CI on preview build                        |
| LCP, desktop broadband                                        | ≤ 2.0 s                  | ⚙ Lighthouse CI                                         |
| Frame time during a scripted 100-move replay, 4× CPU throttle | p95 ≤ 16.7 ms            | Manual DevTools protocol script, run at each phase gate |
| Heap growth after 10 mount/unmount cycles of the cube scene   | ~0 (no monotonic growth) | Manual DevTools heap snapshot at Phase 2 gate           |

Optimize only when a budget is exceeded. Speculative optimization (memoizing everything, custom schedulers, web workers for the engine) is prohibited while budgets are green.

## 11. Code Rules (condensed and binding)

- No duplicated business logic, utilities, components, types, or constants: before creating any new file/function/type, search the repo; if similar exists, reuse or extend it; if you still create new, say why in the PR description.
- No dead code, commented-out code, unused exports, or TODOs without a linked roadmap item. ESLint enforces what it can; the rest is review discipline.
- Every file has one clear responsibility. Prefer plain functions over classes; classes only where identity + lifecycle genuinely exist (Three.js resource managers qualify; a "StatisticsService" does not).
- Backend (Phase 5): every request Zod-validated; controllers thin; business logic in plain modules; queries indexed for every filter used by the app; no N+1 access patterns; Postgres Row Level Security ON for every table from creation.
- Refactoring policy: within the current phase, refactor freely while tests stay green. Renaming/reshaping the engine's public API (§3.4), the event schema (§4.1), stored data schemas, or anything in `DECISIONS.md` requires owner approval (§12).

## 12. Escalation Policy (replaces all "wait for approval" rules)

The agent works **autonomously by default** and is trusted to make reasonable engineering decisions — normal implementation details, internal refactors, project organization within the existing architecture, naming, and other routine engineering calls need no sign-off. It MUST stop and ask the owner only when an action would:

1. change the approved technology stack (§1);
2. change the public `cube-engine` API (§3.4);
3. change the event schema (§4.1), or change a persisted data schema in a non-additive way;
4. introduce paid services or billing;
5. introduce a major runtime dependency (> 30 KB gzip), or any cryptography/auth library;
6. delete or migrate user data destructively;
7. contradict an explicit rule in these documents, or otherwise conflict with the documented architecture.

Everything else — file structure within the layout, component design, implementation details, test design, naming, internal refactors, CSS, copy — is the agent's call. When escalating: state the conflict, propose exactly one recommended option (plus at most two alternatives), and proceed only after approval.

## 13. Documentation Sync

The four documents (`VISION.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `DECISIONS.md`) are the source of truth. Whenever the implementation diverges from them by an approved decision, the same PR MUST update the affected document and add a `DECISIONS.md` entry. The agent MUST NOT invent requirements, silently drop requirements, or simplify requirements for convenience; conflicts are escalated per §12.

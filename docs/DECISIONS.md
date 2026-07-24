# DECISIONS.md — Architectural Decision Log

> Audience: future engineers (human or AI). Each entry explains why the architecture is the way it is, so decisions are not accidentally reversed. New entries are appended, never edited; a reversed decision gets a **new** entry referencing the old one. Entries D-001…D-012 record the 2026-07-21 architectural review that produced the current documents.

---

## D-001 — Pin the full technology stack up front

**Original approach:** For every major stack choice, the coding agent had to propose 3 alternatives with pros/cons and wait for human approval (former `ARCHITECTURE_RULES.md` §2; former Phase 0 existed solely for this).
**New approach:** The stack is pinned in `ARCHITECTURE.md` §1 (React 18 + Vite, TypeScript strict, Three.js/R3F, Zustand, Zod, idb, Supabase, Cloudflare Pages, pnpm, Vitest, Playwright), approved by the owner on 2026-07-21.
**Reason:** An "always propose alternatives" rule is the single largest blocker for autonomous development — it converts every technical fork into a human round-trip, and an agent following it literally would stall constantly. The comparison exercise was performed once, properly, at review time.
**Trade-offs:** Less flexibility if a pinned choice ages badly; changing it now requires an explicit decision entry. Accepted: stability of a pinned, mainstream stack outweighs hypothetical future preference.
**Impact:** Former Phase 0 (stack approval) deleted; roadmap renumbered; escalation policy (§12) narrowed to genuinely owner-level decisions.

## D-002 — Event sourcing is scoped to the SolveAttempt only

**Original approach:** "Design every action as a serializable event (`RotateFace`, `Scramble`, `TimerStarted`)" — unbounded, implying UI actions, preferences, and camera movement could all be event-sourced.
**New approach:** Exactly one event-sourced aggregate: the `SolveAttempt`, with a closed event set and append-only log (`ARCHITECTURE.md` §4). Everything else is plain state.
**Reason:** The features that justify event sourcing (replay, multiplayer sync, cheat detection) all consume solve attempts and nothing else. Applying event sourcing globally is textbook over-engineering: it adds replay/versioning burden to state that never needs history, and an autonomous agent reading "every action" literally would build a CQRS-style app for a cube timer.
**Trade-offs:** If some other domain later needs history (e.g., collaborative co-op sessions), it will need its own explicit design. Accepted: that design should be deliberate anyway.
**Impact:** Massively smaller state-management surface; preferences/keybinds are simple versioned documents; the attempt log doubles as the zero-trust validation payload unchanged.

## D-003 — Undo/redo implemented as appended inverse moves

**Original approach:** `undo()`/`redo()` listed as core engine API alongside an append-only event requirement — mutually contradictory as written (undo that rewrites history breaks event sourcing; an engine with history isn't pure).
**New approach:** The engine exposes only `invertMove`/`invertAlg`. Undo is a practice-mode UI feature that appends the inverse move as a new `MOVE` event. Undo is disabled during timed attempts.
**Reason:** Keeps the engine a pure state-transition library, keeps the event log append-only (replays remain truthful), and eliminates the cheat vector of undoing moves mid-solve.
**Trade-offs:** "Redo" is likewise an appended re-application, so logs of heavy undo sessions grow — irrelevant for practice mode, which isn't validated.
**Impact:** Engine API shrank; event-sourcing invariant ("a log is never edited") holds with no exceptions anywhere in the codebase.

## D-004 — Cubie-level state model, facelet serialization

**Original approach:** Unspecified; "state generation, move validation, serialization" left representation open. An agent would plausibly pick a 54-sticker array — simplest to start, painful later.
**New approach:** Permutation/orientation arrays for corners, edges, and centers (`ARCHITECTURE.md` §3.2); Kociemba-convention 54-char facelet string as the serialization/interop format; `deserialize` rejects unreachable states via parity/twist/flip checks.
**Reason:** BLD trainers, heatmaps, FMC analysis, and future random-state scrambling all operate on permutation/orientation, not stickers. Choosing the cubie model now is the difference between "future features build on the API" and "future features rewrite the engine." Center permutation makes whole-cube rotations (x/y/z) first-class.
**Trade-offs:** Slightly harder initial implementation (orientation math, index tables). Mitigated by the known-answer and property tests required in Phase 1.
**Impact:** The "support BLD/FMC/heatmaps without rewrites" vision requirement became a concrete, testable data-model decision instead of an aspiration.

## D-005 — Plugin system replaced by five concrete extension guarantees

**Original approach:** "The architecture should support future plugins (new timers, skins, analytics) without modifying the core engine."
**New approach:** No plugin system. `ARCHITECTURE.md` §9 defines exactly five obligations (open engine API, replayable attempt logs, observer-only rendering, versioned backend routes, data-driven theming) and explicitly prohibits plugin registries, DI frameworks, and speculative interfaces.
**Reason:** A literal-minded agent would build a plugin loader, sandbox, and registration API that no one will use for years — pure maintenance cost. Every named "plugin" example (timers, skins, analytics) is served by the five guarantees.
**Trade-offs:** True third-party extensions would require real design work later. Accepted: that work would be needed regardless, and would be better informed then.
**Impact:** Removed the largest over-engineering trap in the original documents.

## D-006 — "Single moves only" clarified as a UI rule, not an engine rule

**Original approach:** "Controls: Single moves only… No macros/algorithms" sat in tension with required future features (algorithm visualizers, trainers, scrambles) that must apply sequences.
**New approach:** The _user input surface_ accepts single moves only; the _engine_ applies arbitrary sequences programmatically (`applyAlg`), which is how scrambles and future trainers work (`VISION.md` §3).
**Reason:** Read literally, the original rule forbids implementing scrambling. The distinction between what a user may do and what the software does internally had to be explicit for an agent that follows documents literally.
**Trade-offs:** None.
**Impact:** Removed a direct contradiction between VISION features and its own controls rule.

## D-007 — Blanket approval gates replaced by a narrow escalation policy

**Original approach:** Multiple overlapping stop-and-ask rules ("before any major refactor… wait," "if multiple valid approaches exist, present the options," "when unsure… stop, explain, wait").
**New approach:** `ARCHITECTURE.md` §12: autonomous by default; escalation required only for billing/services, large or security-sensitive dependencies, changes to pinned stack/public API/event schema/persisted schemas, destructive data operations, or direct rule contradictions.
**Reason:** "If multiple valid approaches exist, ask" halts an agent on nearly every function it writes — multiple valid approaches _always_ exist. The narrow list covers everything the owner actually needs to control; the documents themselves now encode the answers an agent would otherwise ask for.
**Trade-offs:** The agent will make some medium-stakes calls the owner might have decided differently. Mitigated by `DECISIONS.md` entries making those calls visible and reversible.
**Impact:** The project can actually run for weeks autonomously; approval becomes an exception path instead of the main loop.

## D-008 — Performance and accessibility targets made measurable

**Original approach:** "First Load < 2 seconds," "60+ FPS on mid-range laptops," "zero memory leaks," "Accessibility First" — none testable as stated (which network? which laptop? measured how?).
**New approach:** `ARCHITECTURE.md` §10.1: concrete budgets with measurement procedures (≤ 450 KB gzip initial JS, Lighthouse desktop ≥ 90, LCP ≤ 2.0 s, p95 frame ≤ 16.7 ms during a scripted 100-move replay at 4× CPU throttle, heap-growth check), several enforced in CI. Accessibility items appear as phase checklist entries (reduced-motion, colorblind/high-contrast themes, input suppression, keyboard reachability).
**Reason:** An unmeasurable budget is either ignored or over-served; both waste effort. "Optimize only when a budget is exceeded" needs budgets that can actually be exceeded.
**Trade-offs:** Budgets chosen at review time may need tuning against real hardware data; changing one requires a decision entry, which is the point.
**Impact:** Performance regressions become CI failures, not opinions; the anti-premature-optimization rule became enforceable.

## D-009 — Roadmap restructured: merged phases, acceptance criteria, rollback rules

**Original approach:** Seven thin phases (0–6) of 2–3 bullet goals each, no completion criteria, no failure handling. Phase 0 was an approval meeting; input (Phase 4) preceded the timer (Phase 5) with an unstated dependency between Space-key semantics.
**New approach:** Six phases (0–5) with Objective, Deliverables, hyper-specific Success Checklists, and Failure & Rollback Triggers; a global Definition of Done; an explicit deferred backlog; Phase 3 must expose the input-suppression hook Phase 4's timer consumes.
**Reason:** An autonomous agent needs an objective "done" test per phase or it either gold-plates forever or declares victory early. Rollback triggers pre-decide behavior under failure, when an agent's judgment is least reliable.
**Trade-offs:** A more prescriptive roadmap is more work to amend. Accepted: amendments go through §13 doc-sync, which is cheap.
**Impact:** Every phase gate is now verifiable by CI plus a short manual script; scope creep into NEXT/LATER features is a named failure condition.

## D-010 — Sync strategy fixed: LWW for preferences, append-only merge for solves

**Original approach:** "Data syncs automatically when reconnected" — no conflict semantics, the classic source of duplicate/lost data in offline-first apps.
**New approach:** Preferences: last-write-wins by `updatedAt`. Solves: immutable after creation, identified by client-generated UUID, merged by set-union, soft-deleted by flag (`ARCHITECTURE.md` §6). Phase 5 requires an exactly-once offline-queue test in CI.
**Reason:** Solves being immutable event logs makes conflict-free merge trivially correct — the design exploits D-002 rather than adding a CRDT or bespoke merge engine. Preferences genuinely can conflict, and LWW is the simplest acceptable answer for non-critical settings.
**Trade-offs:** LWW can drop a concurrent preference edit from another device; acceptable for cosmetic settings, and revisitable if preferences ever carry high-value data.
**Impact:** Sync is specified tightly enough to be built and tested without design meetings.

## D-011 — Server-side validation via shared engine in Supabase Edge Functions

**Original approach:** "The server must be able to validate scrambles, move sequences, and timestamps using the pure logic engine" — correct principle, no mechanism.
**New approach:** `cube-engine` is platform-neutral (no Node/browser APIs, verified by a Deno CI job from Phase 1) and is imported by an Edge Function that re-runs `validateAttempt`; competitive scrambles must be server-issued seeds; attempts carry a server-set `verified` flag; RLS on all tables from creation.
**Reason:** Zero-trust only works if client and server run _identical_ validation logic; a reimplemented server validator would drift. Deciding the runtime (Deno) at engine-design time is what makes "same code both sides" real rather than aspirational.
**Trade-offs:** Engine must stay free of platform APIs forever (enforced by grep test and Deno CI job). Minor constraint for a pure library.
**Impact:** Cheat-resistance is a property of the data model (server-seeded scramble + replayable log + shared validator), not a bolt-on system.

## D-012 — Scope pruned: deferrals made explicit and binding

**Original approach:** Gamepad support, plugin hooks, API versioning "for every API," WCA random-state scrambles, and a feedback system were phrased as present-tense requirements alongside actual near-term work.
**New approach:** `VISION.md` tags every feature NOW/NEXT/LATER with "do not build" force; `/v1/` versioning applies from the first deployed endpoint (Phase 5) rather than to nonexistent APIs; random-move scrambles (with WCA-style adjacency rules) plus dataset-driven case scrambles are the NOW implementation, random-state is NEXT; the roadmap ends with a deferred backlog list to prevent accidental starts.
**Reason:** Autonomous agents over-build ambient requirements. Every future-tense feature needed an explicit "not yet" or it would be scaffolded speculatively.
**Trade-offs:** Random-move scrambles are marginally less uniform than random-state — indistinguishable in casual practice, and competitive integrity (Phase 5+) uses server-issued scrambles whose generator can be upgraded to random-state behind the same seed interface.
**Impact:** The NOW surface is small enough to be built to production quality in six phases; nothing in the LATER list is blocked by any NOW decision.

## D-013 — Escalation policy narrowed further: routine engineering calls need no sign-off

**Original approach:** `ARCHITECTURE.md` §12 (per D-007) already scoped escalation to a short list, but it mixed a broad "add or change an external service" trigger in with billing concerns, and the closing "everything else" sentence didn't explicitly name implementation details or project organization as clearly in-scope for autonomous judgment.
**New approach:** §12 restates the same substantive triggers more precisely — approved technology stack, `cube-engine` public API, event/persisted schema changes, paid services or billing, major runtime dependencies, destructive data migrations, and direct conflicts with the documented architecture — and explicitly states up front that normal implementation details, internal refactors, project organization within the existing architecture, and naming are the agent's call without approval.
**Reason:** In practice the agent was pausing on ordinary engineering judgment calls that were already meant to be autonomous under D-007's intent; the rule needed to say so directly rather than relying on an agent to infer it from a residual "everything else" clause.
**Trade-offs:** None beyond those already accepted in D-007 — the substantive escalation triggers are unchanged, only clarified and consolidated.
**Impact:** `ARCHITECTURE.md` §12 reworded; §1.1, §1.2, and §11 already point back to this section by number (not by item) and remain consistent with it.

## D-014 — Add `cloneState()` to the cube-engine public API

**Original approach:** `ARCHITECTURE.md` §3.4 relied on callers to defensively copy `CubeState` by hand (spreading readonly arrays) whenever a test needed to assert that `applyMove`/`applyAlg` do not mutate their input.
**New approach:** A `cloneState(state: CubeState): CubeState` export returns a deep, structurally independent copy. The §10 property-test suite uses it to snapshot state before a call and assert the original argument is unchanged afterward.
**Reason:** The purity guarantee in §3.1 ("functions... never mutate arguments") was asserted but not directly testable without every test file re-implementing deep-copy logic; a canonical helper makes the guarantee cheap to verify and gives future consumers (undo/redo scratch buffers, trainers, replay tooling) a safe snapshot primitive without reaching into engine internals.
**Trade-offs:** One additional export to keep stable forever, per §3.4's "exact surface" rule. Accepted: the function is trivial (copies of fixed-length numeric arrays) and unlikely to ever need to change shape.
**Impact:** `packages/cube-engine`'s public API surface (§3.4) grows by one function; the §10 property-test list gains a non-mutation check. No other behavior changes.

## D-015 — Gamepad/controller input promoted from LATER to Phase 3

**Original approach:** D-012 classified gamepad/controller input as **LATER** scope; `ARCHITECTURE.md` §7 and `ROADMAP.md` Phase 3 explicitly forbade implementing it alongside keyboard/mouse/touch input.
**New approach:** Gamepad input moves into the current roadmap as part of Phase 3 (`VISION.md` NOW list, `ARCHITECTURE.md` §7, `ROADMAP.md` Phase 3): a connected controller's buttons/d-pad map to moves through the same binding table as the keyboard, with no analog-stick camera control, haptics, or per-controller profiles.
**Reason:** The input system Phase 3 already builds is a binding table plus conflict detection plus a suppression hook; mapping gamepad buttons onto that same table is a thin addition, not a new subsystem, and is more natural to build alongside the rest of the input work than to bolt on later.
**Trade-offs:** Phase 3 grows slightly in scope. Accepted: the addition is deliberately kept minimal (buttons-to-moves only) to avoid re-opening the over-engineering risk D-005/D-012 guarded against.
**Impact:** `VISION.md` NOW/LATER lists, `ARCHITECTURE.md` §7, and `ROADMAP.md` Phase 3 (deliverables, success checklist, failure triggers) and the deferred backlog updated accordingly.

## D-016 — Cube-engine coverage minimum lowered to 90%, 95% kept as target

**Original approach:** `ARCHITECTURE.md` §10 and `ROADMAP.md` Phase 1 enforced a hard ≥ 95% line coverage gate on `cube-engine` in CI.
**New approach:** The enforced minimum is ≥ 90% lines / ≥ 90% branches; 95% lines remains the long-term target, especially for `cube-engine` given its role as the shared client/server validation source of truth.
**Reason:** A hard 95% gate was pushing tests onto trivial code (simple getters, formatting helpers) purely to keep the number green — busywork rather than quality. A 90% floor still enforces thorough testing of the engine's actual logic while leaving room for the aspirational 95% to be reached through genuine coverage of meaningful branches rather than padding.
**Trade-offs:** A small amount of engine code can now go untested without failing CI. Accepted: the property-test suite (§10) already covers the invariants that matter most (purity, reversibility, determinism), independent of the line-coverage percentage.
**Impact:** `ARCHITECTURE.md` §10 and `ROADMAP.md` Phase 1 checklist updated; `apps/web`'s 80% floor is unchanged.

## D-017 — Add `@react-three/test-renderer` as a dev-only dependency (Phase 2)

**Original approach:** N/A — `ARCHITECTURE.md` §1.2's pre-approved dev-dependency list predates any rendering work and has no headless-renderer entry for React Three Fiber.
**New approach:** Added `@react-three/test-renderer@8.2.4` (dev dependency only, `apps/web`) to drive `ROADMAP.md` Phase 2's "automated via a state-to-scene assertion helper" checklist item: it mounts the real `<Cube>` component headlessly in Vitest, advances frames, and walks the resulting Three.js scene graph to assert positions/materials match `serialize()` output — without a real WebGL context (unavailable under jsdom).
**Reason:** §1.2 permits a new dependency when the functionality doesn't already exist in the repo/platform, it's actively maintained, and it's justified here. jsdom cannot provide WebGL, so testing the actual rendered scene graph (not just the pure geometry-mapping function) requires a headless R3F renderer; this is the official `pmndrs`/`react-three-fiber` testing package, version-pinned to the `8.x` line to match our pinned `@react-three/fiber@^8`/React 18 (peer deps: `react >=18 <19`, `@react-three/fiber >=8 <9`), last published 2026-01-20 (within the 12-month freshness bar).
**Trade-offs:** One more dev dependency to keep in sync with `@react-three/fiber`'s major version if that ever changes. Accepted: it ships in devDependencies only, so it has zero effect on the shipped bundle or the 450 KB/30 KB budgets in §1.2/§10.1.
**Impact:** `apps/web/package.json` devDependencies gained one entry; no runtime/bundle impact; enables `apps/web/src/scene/sceneAssertion.test.tsx` (Phase 2).

## D-018 — Vite bumped to 6.x, Vitest to 3.x (targeted security fix, not the latest majors)

**Original approach:** Session 4's audit found 5 `pnpm audit` vulnerabilities (1 critical, 1 high, 3 moderate) across `vitest@2.1.9`/`vite@5.4.21`/`esbuild@0.21.5`, all dev-toolchain-only, deferred as "requires a major-version evaluation."
**New approach:** That evaluation was done. All 5 advisories are patched by `vite >= 6.4.3` (which also bundles `esbuild ^0.25.0`, clearing the esbuild advisory) and `vitest >= 3.2.6` — one major step for each package, not the four-major jump to the latest-latest (`vite@8.1.5`/`vitest@4.1.10`, both published and stable as of this session). Bumped `apps/web` to `vite@^6.4.3` and both packages to `vitest@^3.2.7`/`@vitest/coverage-v8@^3.2.7`; `@vitejs/plugin-react`'s existing `^4.3.3` range already resolves a Vite-6-compatible version, so it was untouched. `pnpm audit` now reports zero vulnerabilities.
**Reason:** Vite 8/Vitest 4 would also work (Vitest 4 requires Vite as an explicit peer, `^6.0.0 || ^7.0.0 || ^8.0.0`, and raises the Node engine floor to `^20.19.0 || >=22.12.0`) but carries materially more migration risk — larger Environment API changes in Vite 7/8, Vitest 4's browser-mode/config rework — for zero additional security benefit over the targeted fix. Deferring that jump is the explicit "explain why to defer" path this evaluation was asked to take for the parts that weren't low-risk.
**Trade-offs:** Vitest 3 surfaced one real regression for `packages/cube-engine`: its `properties.test.ts` runs 5 fully-synchronous 10,000-iteration loops (~35-40s each). Vitest 3's default `testTimeout` (5000ms) now gets enforced even across long synchronous blocks (previously it wasn't, since the event loop being blocked meant the timeout race could never preempt it) — fixed by explicitly setting `testTimeout: 120_000` in `packages/cube-engine/vitest.config.ts`. Separately, Vitest 3's default `'forks'` pool has an open, unfixed bug (upstream `vitest-dev/vitest#8164`, fixed only in `4.0.0-beta.4+`) where its worker-progress RPC channel hardcodes a 60s timeout independent of `testTimeout`, throwing a spurious "Timeout calling onTaskUpdate" unhandled error — and failing the process — once a test file's total synchronous runtime exceeds it (ours is ~180s). Worked around by setting `pool: 'threads'` for `cube-engine` only (confirmed the `'threads'` pool's RPC channel isn't affected); `apps/web`'s tests are all fast and needed no pool change.
**Impact:** `apps/web/package.json` and `packages/cube-engine/package.json` devDependency version bumps; `packages/cube-engine/vitest.config.ts` gained `testTimeout: 120_000` and `pool: 'threads'`, both commented with the upstream cause. No production code changed; bundle size moved from 273.43 KB to 274.87 KB gzip (still comfortably under the 450 KB budget — normal build-tool noise, not a regression). Revisit the `pool: 'threads'` workaround if `cube-engine` ever upgrades to Vitest 4 (the upstream fix would make it unnecessary, though harmless to leave).

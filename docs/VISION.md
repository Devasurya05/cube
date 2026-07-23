# VISION.md — Product Vision

> Audience: everyone on the project, human or AI. This document defines **what** we are building and **why**. It contains no implementation instructions. For technical rules see `ARCHITECTURE.md`; for build order see `ROADMAP.md`; for the history of decisions see `DECISIONS.md`.

---

## 1. The Product

A browser-based Rubik's Cube platform with the polish and ambition of Chess.com: premium design, hyper-performant, and built to scale from a single practice tool into a full competitive ecosystem.

The experience in one sentence: **a beautiful, instantly responsive 3D cube you can scramble, solve, and time — anywhere, on any device, online or offline.**

## 2. Experience Principles

1. **The cube is the centerpiece.** Glossy, vibrant, physically plausible materials with subtle reflections, set in a minimal, immersive, space-like dark environment with soft lighting ("Apple meets SpaceX").
2. **Input latency is sacred.** A keypress must change the logical cube state immediately; animation is cosmetic and must never delay or block the next move.
3. **Works offline, always.** Practicing, timing, and customizing never require a network connection or an account.
4. **Fair by design.** Competitive results are provable. The platform never trusts a client's claim about a solve.
5. **Accessible first, not retrofitted.** Full keyboard navigation, screen-reader labels, colorblind-safe cube themes, reduced-motion mode, and high-contrast mode are launch requirements, not backlog items.

## 3. Feature Scope

Features are tagged by horizon. **NOW** items are in the current roadmap. **NEXT** and **LATER** items are not to be built yet, but the architecture must accommodate them without major rewrites (see `ARCHITECTURE.md` §9 for exactly what "accommodate" requires).

### NOW (current roadmap, Phases 0–5)

- Interactive 3D cube (3×3×3 only) with mouse, touch, keyboard, and gamepad input.
- **Controls:** the user performs single moves only (`R`, `R'`, `U2`, …). The UI never executes macros or algorithms on the user's behalf. (The engine itself can apply move sequences programmatically — this powers scrambles and future trainers, and is not a user-facing macro feature.)
- Fully customizable keybinds with conflict detection and JSON import/export.
- Advanced timer: WCA-style inspection, millisecond precision, penalties (+2 / DNF).
- Session statistics: single, mean, Ao5, Ao12, session mean, personal bests.
- Scramble generation: random-move scrambles plus case scrambles (OLL, PLL, cross-solved) driven by a bundled case dataset.
- Offline-first persistence of solves, sessions, preferences, and keybinds.
- Accounts, cloud sync, and server-side solve validation (final phase of current roadmap).

### NEXT (architecture must support; do not build)

- Training modes: interactive tutorials, F2L/OLL/PLL trainers, algorithm visualizers, move heatmaps.
- Solve replay sharing.
- Random-state (true WCA) scrambles.
- Community feedback system: bug reports, feature suggestions, behavior reports.

### LATER (architecture must not preclude; do not build)

- Multiplayer: 1v1 racing, co-op alternating moves, 2v2, ranked matchmaking, spectator mode.
- Specialist modes: Blindfold (BLD), Multi-Blind, One-Handed (OH), Fewest Moves Challenge (FMC).
- Native mobile apps consuming the same backend API.
- Monetization via optional cosmetics only: cube skins, themes, particle effects, premium materials. **Gameplay advantages are never sold — this is a permanent product rule.**

## 4. Non-Goals

These are deliberate exclusions. Do not build them, scaffold for them, or abstract in anticipation of them:

- Cube sizes other than 3×3×3 (2×2, 4×4, etc.) in the current roadmap.
- A general-purpose plugin system or third-party extension API.
- Physics simulation of the cube (corner cutting, friction). Moves are discrete.
- Social feed, chat, or forums.
- Ads of any kind.

## 5. Success Definition

The current roadmap is successful when a visitor with no account can open the site, get a scramble, solve the cube with their preferred input method, see accurate statistics, close the laptop, reopen it offline, and keep practicing — and when a logged-in user's solves survive device loss and cannot be forged onto a leaderboard.

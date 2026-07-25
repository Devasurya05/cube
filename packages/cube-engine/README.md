# cube-engine

Pure, deterministic, synchronous cube logic — the single source of truth
for cube semantics on both client and server (`ARCHITECTURE.md` §3). Zero
runtime dependencies. Runs unmodified in browser, Node, and Deno.

This document is the "full index tables" reference required by
`ARCHITECTURE.md` §3.2, plus enough of the underlying geometric derivation
that a future maintainer can re-verify or extend it without re-deriving
everything from scratch.

## 1. Coordinate system

The cube is centered at the origin, coordinates in `{-1, 0, 1}`:

| Axis | `-1` | `+1` |
| ---- | ---- | ---- |
| x    | L    | R    |
| y    | D    | U    |
| z    | B    | F    |

A cubie's position is a `(x, y, z)` triple. **Corners** have all three
coordinates non-zero; **edges** have exactly one zero coordinate;
**centers** have exactly two.

## 2. Facelet layout (`serialize`/`deserialize`)

54-character string, faces in the order `U, R, F, D, L, B` (9 characters
each), each face's 9 stickers row-major (top-left to bottom-right, as
viewed from outside that face). Solved state:

```
UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB
```

Each face's row/col directions (`src/faceGrid.ts`) are defined by a fixed
viewing convention — looking at the face from outside, `rowDir` is the
world direction of row 0 (top), `colDir` is the world direction of col 0
(left):

| Face | Normal | Row 0 (top) | Col 0 (left) |
| ---- | ------ | ----------- | ------------ |
| U    | +y     | B           | L            |
| D    | -y     | F           | L            |
| F    | +z     | U           | L            |
| B    | -z     | U           | R            |
| R    | +x     | U           | F            |
| L    | -x     | U           | B            |

This one table (plus the corner/edge/center groupings it produces —
`src/slots.ts`) is the single source of truth for cube geometry; move
tables and facelet serialization both derive from it rather than
duplicating index math.

## 3. Corner indexing (`cp`/`co`, length 8)

| Slot     | 0   | 1   | 2   | 3   | 4   | 5   | 6   | 7   |
| -------- | --- | --- | --- | --- | --- | --- | --- | --- |
| Position | UFR | UFL | UBL | UBR | DFR | DFL | DBL | DBR |

`co[i]` is 0–2: the number of steps (in that slot's own canonical facelet
order — see below) the home corner's "rank-0" sticker has rotated away
from that order's first position.

**Canonical order and chirality.** Each corner's 3 facelets are listed in
an order that must trace a physically consistent rotational direction
around the piece, so that "orientation" only ever expresses a genuine
rotation, never a reflection. The natural axis-rank order (U/D, then F/B,
then R/L) traces that consistent direction for corners where
`x*y*z = +1`, but is the _reverse_ (a reflection) for corners where
`x*y*z = -1` — this is why 4 of the 8 corner names below are not simply
"the position's letters left to right":

| Slot | Position (x,y,z) | `x*y*z` | Canonical facelet order | Name  |
| ---- | ---------------- | ------- | ----------------------- | ----- |
| 0    | UFR (1,1,1)      | +1      | U, F, R                 | `UFR` |
| 1    | UFL (-1,1,1)     | -1      | U, L, F                 | `ULF` |
| 2    | UBL (-1,1,-1)    | +1      | U, B, L                 | `UBL` |
| 3    | UBR (1,1,-1)     | -1      | U, R, B                 | `URB` |
| 4    | DFR (1,-1,1)     | -1      | D, R, F                 | `DRF` |
| 5    | DFL (-1,-1,1)    | +1      | D, F, L                 | `DFL` |
| 6    | DBL (-1,-1,-1)   | -1      | D, L, B                 | `DLB` |
| 7    | DBR (1,-1,-1)    | +1      | D, B, R                 | `DBR` |

This was not a guess: an early version used plain axis-rank order for
every corner, and the first property test run (`applyMove` round trips)
failed with a corner showing an impossible (non-cyclic) color
combination. Re-deriving from the same right-hand-rule convention used
for the move rotation formulas (§5) confirmed the chirality split above.

## 4. Edge indexing (`ep`/`eo`, length 12)

| Slot     | 0   | 1   | 2   | 3   | 4   | 5   | 6   | 7   | 8   | 9   | 10  | 11  |
| -------- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Position | UF  | UR  | UB  | UL  | FR  | FL  | BL  | BR  | DF  | DR  | DB  | DL  |

Edges have no chirality issue: a 2-facelet order has only 2 possible
arrangements, and both are physically real (an edge can be flipped), so
axis-rank order (U/D-or-F/B first, whichever is present, then the other)
is used uniformly. `eo[i]` is 0 or 1.

## 5. Center indexing (`cc`, length 6)

Follows face order directly: `0=U, 1=R, 2=F, 3=D, 4=L, 5=B`. Whole-cube
rotations (`x`/`y`/`z`) and slice moves (`M`/`E`/`S`) move centers; a face
turn (`U D L R F B`) leaves `cc` unchanged (a face turn's own center sits
on the rotation axis, a fixed point — see §6).

## 6. Move grammar and rotation convention

Grammar (`ARCHITECTURE.md` §3.3, `GRAMMAR_VERSION = 2` — `docs/DECISIONS.md`
D-019): `move := base suffix?`, base one of `U D L R F B M E S x y z`,
suffix optional `'` or `2`.

"Clockwise viewed from outside face X" (the WCA definition of a face
turn) is implemented as a quarter turn about X's own axis. Derived via
the standard right-hand-rule cyclic pairing (rotation about +x sends y
toward z; about +y sends z toward x; about +z sends x toward y):

| Move | Axis | Sign (θ)                                  | `affects` (which facelets move) |
| ---- | ---- | ----------------------------------------- | ------------------------------- |
| R    | x    | -90°                                      | `x === 1`                       |
| L    | x    | +90°                                      | `x === -1`                      |
| U    | y    | -90°                                      | `y === 1`                       |
| D    | y    | +90°                                      | `y === -1`                      |
| F    | z    | -90°                                      | `z === 1`                       |
| B    | z    | +90°                                      | `z === -1`                      |
| M    | x    | +90° (matches L — "M follows L")          | `x === 0`                       |
| E    | y    | +90° (matches D — "E follows D")          | `y === 0`                       |
| S    | z    | -90° (matches F — "S follows F")          | `z === 0`                       |
| x    | x    | -90° (matches R, extended to every layer) | all                             |
| y    | y    | -90° (matches U, extended to every layer) | all                             |
| z    | z    | -90° (matches F, extended to every layer) | all                             |

Every rotation formula above was cross-checked at least two independent
ways (clockwise-viewed-from-outside picture reasoning, and the analytic
`(y,z)->(z,-y)`-style formula) before being trusted — see `src/geometry.ts`
and `src/moveTables.ts`. `x`/`y`/`z` extend the same quarter-turn to every
parallel layer (not just one), since a whole-cube rotation is definitionally
"turn every layer on that axis the same way at once." `M`/`E`/`S` follow
the same generic mechanism as every other base (a single `{axis, sign,
affects(position)}` predicate swept over all 54 facelets, `moveTables.ts`
§7) — their `affects` predicate simply matches the zero-coordinate plane
on their axis instead of ±1, which requires no new machinery and
automatically, correctly excludes every corner (no corner ever has a zero
coordinate on any axis). Verified independently in
`knownAnswer.test.ts`: since a whole-cube rotation is exactly its axis's
three disjoint layers turning together, `x` must equal `R`, `L'`, `M'`
combined (and symmetrically for `y`/`z`) — this identity is checked
against `x`/`y`/`z`'s own already-exhaustively-tested behavior, so a wrong
sign on `M`/`E`/`S` would fail it immediately.

**A residual, harmless ambiguity:** these formulas were derived
independently rather than checked against an external reference, so there
is a theoretical chance the whole engine's absolute handedness is the
mirror of the "true" WCA convention. This cannot cause a functional bug —
every property test, group identity (§8), and the bundled case dataset
are direction-agnostic (self-referential to this engine's own
conventions) — it could only ever surface as a visual mismatch once
Phase 2/3 render moves and wire up keybinds, and would be fixable there
(a rendering-layer concern, not an engine rewrite) if ever observed
against a physical cube.

## 7. Move application strategy

`applyMove`/`applyQuarterTurn` work by: serialize the current state to
facelets, apply a precomputed 54-element facelet permutation for the
move (built once, from the geometry above), then decode back to
cp/co/ep/eo/cc. This was a deliberate choice over hand-deriving cubie-level
orientation-delta tables directly: a facelet permutation is simple and
easy to verify by direct enumeration, while orientation bookkeeping is
exactly where the chirality bug above was hiding. Reusing the same
serialize/decode logic that's already independently tested (round-trip
tests, known-answer fixtures) means move application inherits that
correctness rather than needing its own separate proof.

## 8. Reachability (`deserialize`)

Rejects malformed input (wrong length/characters, a facelet triple/pair
that doesn't identify a real corner/edge, a corner shown in a mirrored
arrangement) and unreachable states via:

- **Permutation parity**, combined across all three piece groups:
  `parity(cp) XOR parity(ep) XOR parity(cc) == 0`. Corner-turn-only cube
  theory's familiar "corner parity must equal edge parity" is the special
  case of this where centers never move — it is _not_ sufficient once
  whole-cube rotations are in the grammar. A lone `x`/`y`/`z` from solved
  is corner-parity-even, edge-parity-odd, center-parity-odd (confirmed
  empirically via cycle decomposition), which a 2-way check incorrectly
  rejects as unreachable; the 3-way check is what's actually invariant
  across all 9 generators.
- **Corner twist sum ≡ 0 (mod 3)**.
- **Edge flip sum ≡ 0 (mod 2)**.

Adding slice moves (`M E S`, D-019) required no changes here: they are,
group-theoretically, products of the existing six face-turn generators,
so no state they produce is reachable at all _except_ via states these
checks already correctly validate.

## 9. Bundled case dataset (`src/caseData.json`)

A small, hand-picked set of well-known OLL/PLL algorithms (Sune,
Anti-Sune, the T-shaped OLL, T-perm), each verified structurally (parses,
leaves the first-two-layers untouched, actually changes the last layer)
and — where a specific well-known fact was confident enough to assert —
against known group-theoretic properties (T-perm is self-inverse;
Sune/Anti-Sune have matching order). Deliberately small rather than
exhaustive: extending it is a data change, not an architecture change.

Both OLL and PLL cases are, by construction, "cross-solved" in the sense
`VISION.md` describes (they never touch the first two layers) — there is
no separate cross-specific algorithm category.

## 10. Public API

See `ARCHITECTURE.md` §3.4 for the exact, binding surface; `src/index.ts`
exports precisely that surface. Notable additions beyond the original
spec:

- `cloneState` (`docs/DECISIONS.md` D-014) — a deep copy, used by the
  property-test suite to assert non-mutation, and available to callers
  needing a defensive snapshot.

## 11. Testing

- Property tests (`src/properties.test.ts`): 10,000 seeded-random
  iterations each for apply+invert=identity, `deserialize(serialize(s))
=== s`, non-mutation of `applyMove`/`applyAlg`, and move-order (4×/2×)
  identities — all from random states, not just solved.
- Known-answer fixtures and published algorithm identities
  (`src/knownAnswer.test.ts`).
- Purity grep test (`src/purity.test.ts`) — enforces
  `ARCHITECTURE.md` §3.1 in CI, not just by convention.
- Deno compatibility smoke test (`deno_test.ts`, run against the built
  `dist/` output — see the `cube-engine-deno` CI job) — proves the built
  package runs unmodified under Deno ahead of Phase 5.

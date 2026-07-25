import { describe, expect, it } from 'vitest';
import {
  FACE_ORDER,
  faceGrid,
  faceletPosition,
  moveAxis,
  rotateAboutAxis,
  turnAngle,
  type Vec3,
} from '../scene/cubeGeometry';
import { pickSwipeDirection3D, resolveSwipe, type ScreenPoint } from './resolveSwipe';

function negate(v: Vec3): Vec3 {
  return { x: -v.x, y: -v.y, z: -v.z };
}

describe('resolveSwipe', () => {
  it('a known fixture: swiping toward the back (B) on the U-face sticker of the URF corner resolves to plain R', () => {
    // Manually verified: a plain R turn (turnAngle sign per MOVE_GENERATORS)
    // sends the URF corner (1,1,1) to (1,1,-1) — a displacement of
    // (0,0,-2), i.e. toward B — matching this swipe direction exactly.
    const move = resolveSwipe(faceGrid('U').normal, { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: -1 });
    expect(move).toEqual({ base: 'R', suffix: undefined });
  });

  it('a known fixture: swiping toward the front (F) on the U-face sticker of the URB corner resolves to prime R', () => {
    // Manually verified: a prime R turn sends the URB corner (1,1,-1) to
    // (1,1,1) — displacement (0,0,2), i.e. toward F — matching this swipe.
    const move = resolveSwipe(faceGrid('U').normal, { x: 1, y: 1, z: -1 }, { x: 0, y: 0, z: 1 });
    expect(move).toEqual({ base: 'R', suffix: "'" });
  });

  it('resolves rather than rejecting a swipe pointing further into the lattice extreme the piece already occupies (Foundation Completion Pass: corner dead zone closed)', () => {
    // The URF corner (z=1) is already at the front-most row — the old
    // net-chord model rejected this outright (see docs/DECISIONS.md's
    // Foundation Completion Pass entry). The new tangent-direction model
    // asks a different question — "which rotation moves *this exact
    // point* toward +z right now" — which has a real answer: R' (hand
    // -verified: primeTangent at (1,1,1) for axis x is (0,-1,1), whose z
    // component is positive, matching this swipe).
    const move = resolveSwipe(faceGrid('U').normal, { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: 1 });
    expect(move).toEqual({ base: 'R', suffix: "'" });
  });

  it('a known fixture: a horizontal swipe on the R-face sticker of the UR edge resolves to U', () => {
    // The UR edge (1,1,0) sits in the U layer; horizontal (colDir, z-axis)
    // swipes on a side face target the U/D pair, per the cross-product
    // convention (see the module doc comment).
    const move = resolveSwipe(faceGrid('R').normal, { x: 1, y: 1, z: 0 }, { x: 0, y: 0, z: 1 });
    expect(move?.base).toBe('U');
  });

  it('resolves a vertical swipe on the UR edge to a slice move now that M/E/S exist (Foundation Completion Pass: edge dead zone closed)', () => {
    // The UR edge (1,1,0) has a zero z-coordinate — under the pre-D-019
    // grammar there was no move for this axis at all (returned null).
    // Now it resolves to the S slice move that shares the z-axis (hand
    // -verified: primeTangent at (1,1,0) for axis z is (1,-1,0), whose y
    // component is negative, so this rowDir swipe — (0,1,0) — picks S').
    const move = resolveSwipe(faceGrid('R').normal, { x: 1, y: 1, z: 0 }, { x: 0, y: 1, z: 0 });
    expect(move).toEqual({ base: 'S', suffix: "'" });
  });

  it('resolves a face-center sticker to a slice move on both candidate axes (Foundation Completion Pass: center dead zone closed)', () => {
    // The R-face center (1,0,0) has a zero coordinate on both non-normal
    // axes (y and z) — every candidate direction used to be a dead zone
    // (the whole reason M/E/S are needed to resolve a center touch at
    // all). Both now resolve to a real slice move.
    const rowMove = resolveSwipe(faceGrid('R').normal, { x: 1, y: 0, z: 0 }, faceGrid('R').rowDir);
    expect(rowMove?.base).toBe('S');
    const colMove = resolveSwipe(faceGrid('R').normal, { x: 1, y: 0, z: 0 }, faceGrid('R').colDir);
    expect(colMove?.base).toBe('E');
  });

  it('exhaustively: every face, every sticker, and all 4 candidate directions resolve to a move whose early-turn motion follows the swipe (no dead zones)', () => {
    let resolvedCount = 0;
    let nullCount = 0;

    for (const face of FACE_ORDER) {
      const grid = faceGrid(face);
      const directions: readonly Vec3[] = [
        grid.rowDir,
        negate(grid.rowDir),
        grid.colDir,
        negate(grid.colDir),
      ];

      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const position = faceletPosition(face, row, col);

          for (const dir of directions) {
            const move = resolveSwipe(grid.normal, position, dir);

            if (move === null) {
              nullCount++;
              continue;
            }
            resolvedCount++;

            // Sample early in the real turn (15% of the way through the
            // resolved move's own turnAngle) rather than the full 90°/180°
            // net displacement — the net endpoint is a poor proxy for "did
            // this follow the drag" (that's precisely what broke the old
            // model at lattice extremes); the early motion is what a live
            // grab-and-follow drag actually shows the user, and is
            // computed here independently of resolveSwipe's own internal
            // closed-form tangent formula (via the full rotateAboutAxis
            // path the animation loop itself uses), so this is a real
            // cross-check, not a restatement of the implementation.
            const angle = turnAngle(move) * 0.15;
            const rotated = rotateAboutAxis(position, moveAxis(move.base), angle);
            const displacement: Vec3 = {
              x: rotated.x - position.x,
              y: rotated.y - position.y,
              z: rotated.z - position.z,
            };
            const dotProduct =
              displacement.x * dir.x + displacement.y * dir.y + displacement.z * dir.z;
            expect(dotProduct).toBeGreaterThan(0);
          }
        }
      }
    }

    // Every one of the 216 combinations (6 faces * 9 stickers * 4
    // directions) now resolves — the direct, exhaustive evidence that the
    // Foundation Completion Pass closed all three diagnosed dead zones
    // (corner, edge, center). geometrically guaranteed: `dominantAxis`
    // can only return null if the swiped direction were parallel to the
    // touched face's own normal, which none of rowDir/colDir/their
    // negations ever are.
    expect(resolvedCount).toBe(6 * 9 * 4);
    expect(nullCount).toBe(0);
  });
});

describe('pickSwipeDirection3D', () => {
  // A simple orthographic "camera looking down -z" projector: world +y is
  // screen-up, world +x is screen-right, world z is ignored. Screen y is
  // flipped (screen y grows downward) to match pointer-event conventions.
  function frontProjector(world: Vec3): ScreenPoint {
    return { x: world.x, y: -world.y };
  }

  it('picks rowDir for an on-screen upward swipe on the F face', () => {
    const grid = faceGrid('F');
    const picked = pickSwipeDirection3D(
      grid,
      { x: 0, y: 0, z: 1 },
      { dx: 0, dy: -10 },
      frontProjector,
    );
    expect(picked).toEqual(grid.rowDir); // F.rowDir = {0,1,0}, world-up
  });

  it('picks -rowDir for an on-screen downward swipe on the F face', () => {
    const grid = faceGrid('F');
    const picked = pickSwipeDirection3D(
      grid,
      { x: 0, y: 0, z: 1 },
      { dx: 0, dy: 10 },
      frontProjector,
    );
    expect(picked).toEqual(negate(grid.rowDir));
  });

  it('picks colDir for an on-screen leftward swipe on the F face', () => {
    const grid = faceGrid('F');
    // F.colDir = {-1,0,0} = world-left = screen-left under this projector.
    const picked = pickSwipeDirection3D(
      grid,
      { x: 0, y: 0, z: 1 },
      { dx: -10, dy: 0 },
      frontProjector,
    );
    expect(picked).toEqual(grid.colDir);
  });

  it('picks -colDir for an on-screen rightward swipe on the F face', () => {
    const grid = faceGrid('F');
    const picked = pickSwipeDirection3D(
      grid,
      { x: 0, y: 0, z: 1 },
      { dx: 10, dy: 0 },
      frontProjector,
    );
    expect(picked).toEqual(negate(grid.colDir));
  });

  it('picks the best-aligned direction for a diagonal swipe', () => {
    const grid = faceGrid('F');
    // Mostly-up, slightly-right: rowDir should still win.
    const picked = pickSwipeDirection3D(
      grid,
      { x: 0, y: 0, z: 1 },
      { dx: 2, dy: -10 },
      frontProjector,
    );
    expect(picked).toEqual(grid.rowDir);
  });
});

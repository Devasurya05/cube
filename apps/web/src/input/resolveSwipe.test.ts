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

  it('returns null for a swipe pointing further into the lattice extreme the piece already occupies', () => {
    // The URF corner (z=1) is already at the front-most row; no single
    // quarter turn of R can move it further toward +z (its two reachable
    // neighbors are URB and DRF — see resolveSwipe's doc comment on why
    // plain/prime displacements are always perpendicular, never opposite).
    // Forcing a "least-bad" choice here would visibly turn the wrong way
    // relative to the swipe, so this is treated as no match.
    const move = resolveSwipe(faceGrid('U').normal, { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: 1 });
    expect(move).toBeNull();
  });

  it('a known fixture: a horizontal swipe on the R-face sticker of the UR edge resolves to U', () => {
    // The UR edge (1,1,0) sits in the U layer; horizontal (colDir, z-axis)
    // swipes on a side face target the U/D pair, per the cross-product
    // convention (see the module doc comment).
    const move = resolveSwipe(faceGrid('R').normal, { x: 1, y: 1, z: 0 }, { x: 0, y: 0, z: 1 });
    expect(move?.base).toBe('U');
  });

  it('returns null for a swipe direction the touched piece is not part of the corresponding layer for', () => {
    // The UR edge (1,1,0) is not part of any F/B layer (z=0); a vertical
    // (rowDir, y-axis) swipe on its R-face sticker would target F/B, which
    // this specific piece can't resolve to.
    const move = resolveSwipe(faceGrid('R').normal, { x: 1, y: 1, z: 0 }, { x: 0, y: 1, z: 0 });
    expect(move).toBeNull();
  });

  it('returns null when touching a face-center cubie (ambiguous on both candidate axes)', () => {
    for (const dir of [faceGrid('R').rowDir, faceGrid('R').colDir]) {
      expect(resolveSwipe(faceGrid('R').normal, { x: 1, y: 0, z: 0 }, dir)).toBeNull();
    }
  });

  it('exhaustively: for every face, every one of its 9 stickers, and all 4 candidate swipe directions, a resolved move animates in exactly the swiped direction', () => {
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

            const angle = turnAngle(move);
            const rotated = rotateAboutAxis(position, moveAxis(move.base), angle);
            const displacement: Vec3 = {
              x: rotated.x - position.x,
              y: rotated.y - position.y,
              z: rotated.z - position.z,
            };

            // The displacement must have a positive component in the
            // swiped direction — i.e. the animated turn visually follows
            // the swipe, not the opposite way and not some unrelated axis.
            // Note this does NOT mean displacement is exactly parallel to
            // `dir`: a touched corner's 90°-rotation displacement always
            // is (adjacent corners of a square differ in exactly one
            // sign), but a touched *edge* piece's displacement is
            // diagonal relative to its own swipe (edge midpoints of a
            // square move to an adjacent edge midpoint, which is a
            // diagonal step) — still the closest a single quarter turn can
            // get, and still positively aligned, just not parallel.
            const dotProduct =
              displacement.x * dir.x + displacement.y * dir.y + displacement.z * dir.z;
            expect(dotProduct).toBeGreaterThan(0);
          }
        }
      }
    }

    // Sanity check the exhaustive sweep actually exercised both branches
    // (216 total combinations: 6 faces * 9 stickers * 4 directions).
    expect(resolvedCount + nullCount).toBe(6 * 9 * 4);
    expect(resolvedCount).toBeGreaterThan(0);
    expect(nullCount).toBeGreaterThan(0);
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

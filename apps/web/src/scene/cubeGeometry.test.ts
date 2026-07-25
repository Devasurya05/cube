import { describe, expect, it } from 'vitest';
import {
  applyAlg,
  applyMove,
  createSolvedState,
  parseAlg,
  serialize,
  type MoveBase,
} from 'cube-engine';
import {
  cubiesFromFacelets,
  faceletPosition,
  moveAffectsPosition,
  moveAxis,
  turnAngle,
  type Axis,
  type Cubie,
  type Face,
  type Vec3,
} from './cubeGeometry';

describe('cubiesFromFacelets', () => {
  it('groups the solved facelet string into 26 cubies: 8 corners, 12 edges, 6 centers', () => {
    const cubies = cubiesFromFacelets(serialize(createSolvedState()));
    expect(cubies).toHaveLength(26);

    const byStickerCount = { 1: 0, 2: 0, 3: 0 } as Record<number, number>;
    for (const cubie of cubies) {
      byStickerCount[cubie.stickers.length] = (byStickerCount[cubie.stickers.length] ?? 0) + 1;
    }
    expect(byStickerCount[3]).toBe(8); // corners
    expect(byStickerCount[2]).toBe(12); // edges
    expect(byStickerCount[1]).toBe(6); // centers

    // total sticker count must equal all 54 facelets, none dropped/duplicated
    const totalStickers = cubies.reduce((sum, c) => sum + c.stickers.length, 0);
    expect(totalStickers).toBe(54);
  });

  it('on a solved cube every sticker color equals the physical face it sits on', () => {
    const cubies = cubiesFromFacelets(serialize(createSolvedState()));
    for (const cubie of cubies) {
      for (const sticker of cubie.stickers) {
        expect(sticker.color).toBe(sticker.face);
      }
    }
  });

  it('never produces duplicate cubie positions', () => {
    const state = applyAlg(createSolvedState(), parseAlg("R U R' U' F2 D L' B x y'"));
    const cubies = cubiesFromFacelets(serialize(state));
    const keys = cubies.map((c) => `${c.position.x},${c.position.y},${c.position.z}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(cubies).toHaveLength(26);
  });

  it('matches serialize() output for a scrambled state (round trip via position/face)', () => {
    const state = applyAlg(createSolvedState(), parseAlg("R U R' U'"));
    const facelets = serialize(state);
    const cubies = cubiesFromFacelets(facelets);
    // Reconstruct a 54-length array by re-deriving each facelet's index from
    // (position, face) and check the color matches the original string.
    for (const cubie of cubies) {
      for (const sticker of cubie.stickers) {
        const matchIndex = [...facelets].findIndex((_, i) => {
          const face = (['U', 'R', 'F', 'D', 'L', 'B'] as const)[Math.floor(i / 9)];
          if (face !== sticker.face) return false;
          const row = Math.floor((i % 9) / 3);
          const col = i % 3;
          const pos = faceletPosition(face, row, col);
          return (
            pos.x === cubie.position.x && pos.y === cubie.position.y && pos.z === cubie.position.z
          );
        });
        expect(matchIndex).toBeGreaterThanOrEqual(0);
        expect(facelets[matchIndex]).toBe(sticker.color);
      }
    }
  });
});

describe('moveAxis / moveAffectsPosition', () => {
  it('R affects exactly the x=1 layer, about the x axis', () => {
    expect(moveAxis('R')).toBe('x');
    expect(moveAffectsPosition('R', { x: 1, y: 1, z: 1 })).toBe(true);
    expect(moveAffectsPosition('R', { x: -1, y: 1, z: 1 })).toBe(false);
    expect(moveAffectsPosition('R', { x: 0, y: 1, z: 0 })).toBe(false);
  });

  it('whole-cube rotations affect every position', () => {
    for (const base of ['x', 'y', 'z'] as const) {
      expect(moveAffectsPosition(base, { x: 0, y: 0, z: 0 })).toBe(true);
      expect(moveAffectsPosition(base, { x: 1, y: -1, z: 0 })).toBe(true);
    }
  });

  const faceLayers: Record<Face, (p: { x: number; y: number; z: number }) => boolean> = {
    U: (p) => p.y === 1,
    D: (p) => p.y === -1,
    L: (p) => p.x === -1,
    R: (p) => p.x === 1,
    F: (p) => p.z === 1,
    B: (p) => p.z === -1,
  };
  it.each(Object.keys(faceLayers) as Face[])('%s affects exactly its documented layer', (base) => {
    const positions = [
      { x: 1, y: 1, z: 1 },
      { x: -1, y: 1, z: 1 },
      { x: 0, y: -1, z: 1 },
      { x: -1, y: -1, z: -1 },
      { x: 0, y: 0, z: -1 },
    ];
    for (const p of positions) {
      expect(moveAffectsPosition(base, p)).toBe(faceLayers[base](p));
    }
  });
});

describe('turnAngle', () => {
  it('base quarter turns match README §6 signs', () => {
    expect(turnAngle({ base: 'R', suffix: undefined })).toBeCloseTo(-Math.PI / 2);
    expect(turnAngle({ base: 'L', suffix: undefined })).toBeCloseTo(Math.PI / 2);
    expect(turnAngle({ base: 'U', suffix: undefined })).toBeCloseTo(-Math.PI / 2);
    expect(turnAngle({ base: 'D', suffix: undefined })).toBeCloseTo(Math.PI / 2);
    expect(turnAngle({ base: 'F', suffix: undefined })).toBeCloseTo(-Math.PI / 2);
    expect(turnAngle({ base: 'B', suffix: undefined })).toBeCloseTo(Math.PI / 2);
  });

  it('prime moves spin the short way (opposite of the base quarter turn)', () => {
    expect(turnAngle({ base: 'R', suffix: "'" })).toBeCloseTo(Math.PI / 2);
    expect(turnAngle({ base: 'L', suffix: "'" })).toBeCloseTo(-Math.PI / 2);
  });

  it('double moves are a half turn in the base direction', () => {
    expect(turnAngle({ base: 'R', suffix: '2' })).toBeCloseTo(-Math.PI);
    expect(turnAngle({ base: 'U', suffix: '2' })).toBeCloseTo(-Math.PI);
  });
});

describe('cross-check against real engine behavior (drift guard)', () => {
  // apps/web independently re-derives the engine's rotation convention from
  // the *public* README tables (ARCHITECTURE.md §3.4 keeps the engine's own
  // GENERATORS table unexported). Every other test above checks this file's
  // functions against manually-written expectations, which would stay green
  // even if the engine's actual convention ever changed underneath it — a
  // silent visual bug (the cube spinning the wrong way), not a thrown error.
  // These tests instead cross-check moveAffectsPosition/moveAxis/turnAngle
  // against what applyMove *actually does*.

  function cubieIdentity(cubie: Cubie): string {
    return cubie.stickers
      .map((s) => s.color)
      .sort()
      .join('');
  }

  function rotate(p: Vec3, axis: Axis, angle: number): Vec3 {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    if (axis === 'x') return { x: p.x, y: p.y * cos - p.z * sin, z: p.y * sin + p.z * cos };
    if (axis === 'y') return { x: p.z * sin + p.x * cos, y: p.y, z: p.z * cos - p.x * sin };
    return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos, z: p.z };
  }

  function round(p: Vec3): Vec3 {
    // `+ 0` normalizes -0 to +0 (Math.round can produce -0 for tiny negative
    // floating-point residue), so toEqual doesn't spuriously fail on sign.
    return { x: Math.round(p.x) + 0, y: Math.round(p.y) + 0, z: Math.round(p.z) + 0 };
  }

  const ALL_BASES: readonly MoveBase[] = [
    'U',
    'D',
    'L',
    'R',
    'F',
    'B',
    'M',
    'E',
    'S',
    'x',
    'y',
    'z',
  ];

  it.each(ALL_BASES)('%s: moveAffectsPosition/moveAxis/turnAngle match applyMove', (base) => {
    // A scrambled (not solved) starting state: every piece keeps a unique
    // sticker-color combination either way, but this avoids relying on any
    // solved-state symmetry to make the check meaningful.
    const before = applyAlg(createSolvedState(), parseAlg("R U R' U' F2 D L' B"));
    const after = applyMove(before, { base, suffix: undefined });

    const beforeCubies = cubiesFromFacelets(serialize(before));
    const afterByIdentity = new Map(
      cubiesFromFacelets(serialize(after)).map((c) => [cubieIdentity(c), c.position]),
    );

    const axis = moveAxis(base);
    const angle = turnAngle({ base, suffix: undefined });
    let sawAtLeastOneMove = false;

    for (const cubie of beforeCubies) {
      const newPos = afterByIdentity.get(cubieIdentity(cubie))!;
      const moved =
        newPos.x !== cubie.position.x ||
        newPos.y !== cubie.position.y ||
        newPos.z !== cubie.position.z;

      if (moved) {
        sawAtLeastOneMove = true;
        expect(
          moveAffectsPosition(base, cubie.position),
          `${base}: ${JSON.stringify(cubie.position)} moved but was not predicted as affected`,
        ).toBe(true);
        expect(
          round(rotate(cubie.position, axis, angle)),
          `${base}: predicted rotation of ${JSON.stringify(cubie.position)} doesn't match where it actually moved to`,
        ).toEqual(newPos);
        continue;
      }

      // Not moved. The documented exception: any center sitting exactly ON
      // the rotation axis is a geometric fixed point (rotating about an
      // axis never moves points on that axis) even though it physically
      // rotates in place — true for a face turn's own center (README.md
      // §5, one fixed point) and for a whole-cube rotation's two
      // axis-aligned centers alike (e.g. 'x' fixes both the R and L
      // centers). moveAffectsPosition correctly still reports these as
      // affected for animation purposes.
      const isCenter =
        [cubie.position.x, cubie.position.y, cubie.position.z].filter((c) => c !== 0).length === 1;
      const isOnRotationAxis =
        (axis === 'x' && cubie.position.x !== 0) ||
        (axis === 'y' && cubie.position.y !== 0) ||
        (axis === 'z' && cubie.position.z !== 0);
      const isOwnCenterException = isCenter && isOnRotationAxis;

      if (!isOwnCenterException) {
        expect(
          moveAffectsPosition(base, cubie.position),
          `${base}: ${JSON.stringify(cubie.position)} did not move but was predicted as affected`,
        ).toBe(false);
      }
    }

    // Sanity: every base actually moves at least one piece from this state
    // (guards against the test accidentally validating nothing).
    expect(sawAtLeastOneMove).toBe(true);
  });
});

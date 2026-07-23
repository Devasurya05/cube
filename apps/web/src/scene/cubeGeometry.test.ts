import { describe, expect, it } from 'vitest';
import { applyAlg, createSolvedState, parseAlg, serialize } from 'cube-engine';
import {
  cubiesFromFacelets,
  faceletPosition,
  moveAffectsPosition,
  moveAxis,
  turnAngle,
  type Face,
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

import { describe, expect, it } from 'vitest';
import { FACE_ORDER } from './faceGrid.js';
import { CENTER_SLOTS, CORNER_NAMES, CORNER_SLOTS, EDGE_NAMES, EDGE_SLOTS } from './slots.js';

describe('slot geometry sanity', () => {
  it('has the right slot counts and facelet arities', () => {
    expect(CORNER_SLOTS).toHaveLength(8);
    expect(EDGE_SLOTS).toHaveLength(12);
    expect(CENTER_SLOTS).toHaveLength(6);
    for (const s of CORNER_SLOTS) expect(s.facelets).toHaveLength(3);
    for (const s of EDGE_SLOTS) expect(s.facelets).toHaveLength(2);
    for (const s of CENTER_SLOTS) expect(s.facelets).toHaveLength(1);
  });

  it('covers every facelet index 0-53 exactly once', () => {
    const all = [
      ...CORNER_SLOTS.flatMap((s) => s.facelets),
      ...EDGE_SLOTS.flatMap((s) => s.facelets),
      ...CENTER_SLOTS.flatMap((s) => s.facelets),
    ];
    expect(all).toHaveLength(54);
    expect(new Set(all).size).toBe(54);
    const sorted = [...all].sort((a, b) => a - b);
    expect(sorted).toEqual(Array.from({ length: 54 }, (_, i) => i));
  });

  it('each corner slot touches exactly the 3 faces its name implies', () => {
    CORNER_SLOTS.forEach((slot, i) => {
      const name = CORNER_NAMES[i]!;
      const expectedFaces = new Set(name.split(''));
      const actualFaces = new Set(slot.facelets.map((f) => FACE_ORDER[Math.floor(f / 9)]));
      expect(actualFaces).toEqual(expectedFaces);
    });
  });

  it('each edge slot touches exactly the 2 faces its name implies', () => {
    EDGE_SLOTS.forEach((slot, i) => {
      const name = EDGE_NAMES[i]!;
      const expectedFaces = new Set(name.split(''));
      const actualFaces = new Set(slot.facelets.map((f) => FACE_ORDER[Math.floor(f / 9)]));
      expect(actualFaces).toEqual(expectedFaces);
    });
  });
});

import { describe, expect, it } from 'vitest';
import { parseAlg } from 'cube-engine';
import { ALL_MOVES, ALL_MOVE_IDS, moveFromId, moveId } from './moveIds';

describe('moveIds', () => {
  it('enumerates exactly the 27 moves of the v1 grammar (18 face turns + 9 rotations)', () => {
    expect(ALL_MOVES).toHaveLength(27);
    expect(new Set(ALL_MOVE_IDS).size).toBe(27);
  });

  it('every id round-trips through moveFromId back to an equivalent Move', () => {
    for (const id of ALL_MOVE_IDS) {
      const move = moveFromId(id);
      expect(move).toBeDefined();
      expect(moveId(move!)).toBe(id);
    }
  });

  it('moveId agrees with parseAlg for every move', () => {
    for (const id of ALL_MOVE_IDS) {
      const [parsed] = parseAlg(id);
      expect(parsed).toEqual(moveFromId(id));
    }
  });

  it('moveFromId returns undefined for an unknown id', () => {
    expect(moveFromId('M')).toBeUndefined();
    expect(moveFromId('')).toBeUndefined();
  });
});

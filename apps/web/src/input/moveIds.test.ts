import { describe, expect, it } from 'vitest';
import { parseAlg } from 'cube-engine';
import { ALL_MOVES, ALL_MOVE_IDS, moveFromId, moveId } from './moveIds';

describe('moveIds', () => {
  it('enumerates exactly the 36 moves of the grammar (18 face turns + 9 slice moves + 9 rotations)', () => {
    expect(ALL_MOVES).toHaveLength(36);
    expect(new Set(ALL_MOVE_IDS).size).toBe(36);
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
    expect(moveFromId('Rw')).toBeUndefined(); // wide moves stay out of the grammar (D-019)
    expect(moveFromId('')).toBeUndefined();
  });
});

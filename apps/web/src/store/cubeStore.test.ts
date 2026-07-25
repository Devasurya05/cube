import { describe, expect, it, beforeEach } from 'vitest';
import { createSolvedState, isSolved, parseAlg } from 'cube-engine';
import { newMoveLogEntriesSince, useCubeStore } from './cubeStore';

beforeEach(() => {
  useCubeStore.getState().reset();
});

describe('useCubeStore', () => {
  it('starts solved with an empty move log', () => {
    const state = useCubeStore.getState();
    expect(state.cubeState).toEqual(createSolvedState());
    expect(state.moveLog).toEqual([]);
  });

  it('dispatchMove updates cubeState and appends exactly one log entry', () => {
    const [move] = parseAlg('R');
    useCubeStore.getState().dispatchMove(move!);
    const state = useCubeStore.getState();
    expect(state.moveLog).toHaveLength(1);
    expect(state.moveLog[0]!.move).toEqual(move);
    expect(state.moveLog[0]!.after).toEqual(state.cubeState);
    expect(state.moveLog[0]!.before).toEqual(createSolvedState());
    expect(isSolved(state.cubeState)).toBe(false);
  });

  it('dispatchAlg appends one log entry per move, in order, with correct before/after chaining', () => {
    const moves = parseAlg("R U R' U'");
    useCubeStore.getState().dispatchAlg(moves);
    const { moveLog } = useCubeStore.getState();
    expect(moveLog).toHaveLength(4);
    moveLog.forEach((entry, i) => {
      expect(entry.move).toEqual(moves[i]);
      if (i > 0) expect(entry.before).toEqual(moveLog[i - 1]!.after);
    });
  });

  it('applying the algorithm 6 times returns to solved (published identity) and log has 24 entries', () => {
    const moves = parseAlg("R U R' U'");
    for (let i = 0; i < 6; i++) {
      useCubeStore.getState().dispatchAlg(moves);
    }
    const state = useCubeStore.getState();
    expect(isSolved(state.cubeState)).toBe(true);
    expect(state.moveLog).toHaveLength(24);
  });

  it('scramble dispatches the requested number of moves deterministically by seed', () => {
    useCubeStore.getState().scramble(42, 25);
    const afterFirst = useCubeStore.getState().cubeState;
    expect(useCubeStore.getState().moveLog).toHaveLength(25);

    useCubeStore.getState().reset();
    useCubeStore.getState().scramble(42, 25);
    expect(useCubeStore.getState().cubeState).toEqual(afterFirst);
  });

  it('reset returns to solved and clears the move log', () => {
    useCubeStore.getState().scramble(1, 10);
    useCubeStore.getState().reset();
    const state = useCubeStore.getState();
    expect(state.cubeState).toEqual(createSolvedState());
    expect(state.moveLog).toEqual([]);
  });

  it('caps the move log at 512 entries, keeping the most recent ones', () => {
    const [move] = parseAlg('U');
    for (let i = 0; i < 520; i++) {
      useCubeStore.getState().dispatchMove(move!);
    }
    const { moveLog } = useCubeStore.getState();
    expect(moveLog).toHaveLength(512);
    // seq is intentionally not tied to an absolute starting value (reset()
    // never rewinds it — see the regression test below), so assert the
    // *shape* instead: strictly consecutive, ending at the most recent one.
    for (let i = 1; i < moveLog.length; i++) {
      expect(moveLog[i]!.seq).toBe(moveLog[i - 1]!.seq + 1);
    }
  });

  it('regression: reset() does not rewind nextSeq, so a move dispatched after reset is still newer than everything consumed before it', () => {
    // Simulates the real bug: something (the animation layer, in
    // practice) has already "seen" every seq up through a prior scramble.
    useCubeStore.getState().scramble(7, 25);
    const highestSeqBeforeReset = useCubeStore.getState().moveLog.at(-1)!.seq;

    useCubeStore.getState().reset();
    const [move] = parseAlg('R');
    useCubeStore.getState().dispatchMove(move!);

    const newEntry = useCubeStore.getState().moveLog.at(-1)!;
    expect(newEntry.seq).toBeGreaterThan(highestSeqBeforeReset);
  });
});

describe('newMoveLogEntriesSince', () => {
  it('returns only entries with seq strictly greater than sinceSeq, in order', () => {
    useCubeStore.getState().dispatchAlg(parseAlg("R U R' U'"));
    const { moveLog } = useCubeStore.getState();

    expect(newMoveLogEntriesSince(moveLog, -1)).toEqual(moveLog);
    expect(newMoveLogEntriesSince(moveLog, moveLog[1]!.seq)).toEqual(moveLog.slice(2));
    expect(newMoveLogEntriesSince(moveLog, moveLog.at(-1)!.seq)).toEqual([]);
  });

  it('returns an empty array for an empty log', () => {
    expect(newMoveLogEntriesSince([], -1)).toEqual([]);
  });
});

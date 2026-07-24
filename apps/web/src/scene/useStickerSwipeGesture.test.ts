import { describe, expect, it } from 'vitest';
import { endGestureTracking, recordGestureMove, tryStartGesture } from './useStickerSwipeGesture';

function makeGesture(startX = 0, startY = 0) {
  return {
    face: 'U' as const,
    position: { x: 0, y: 1, z: 0 },
    startX,
    startY,
    lastX: startX,
    lastY: startY,
  };
}

describe('tryStartGesture', () => {
  it('starts a gesture when no other gesture is active', () => {
    const gestures = new Map();
    const gesture = makeGesture();
    expect(tryStartGesture(gestures, 1, gesture)).toBe(true);
    expect(gestures.get(1)).toBe(gesture);
  });

  it('ignores a second pointer while a gesture from a different pointer is already active', () => {
    const gestures = new Map();
    tryStartGesture(gestures, 1, makeGesture());
    const secondGesture = makeGesture(50, 50);
    expect(tryStartGesture(gestures, 2, secondGesture)).toBe(false);
    expect(gestures.size).toBe(1);
    expect(gestures.has(2)).toBe(false);
    // The first gesture must be completely untouched by the rejected start.
    expect(gestures.get(1)).not.toBe(secondGesture);
  });
});

describe('recordGestureMove', () => {
  it('updates lastX/lastY for the pointer that owns the gesture', () => {
    const gestures = new Map();
    tryStartGesture(gestures, 1, makeGesture());
    recordGestureMove(gestures, 1, 10, 20);
    expect(gestures.get(1)).toMatchObject({ lastX: 10, lastY: 20 });
  });

  it('ignores move events from a pointer that never started a tracked gesture', () => {
    const gestures = new Map();
    const gesture = makeGesture();
    tryStartGesture(gestures, 1, gesture);
    recordGestureMove(gestures, 2, 999, 999); // unrelated second finger
    expect(gestures.get(1)).toMatchObject({ lastX: gesture.startX, lastY: gesture.startY });
    expect(gestures.has(2)).toBe(false);
  });
});

describe('endGestureTracking', () => {
  it('removes and returns the gesture for the matching pointer', () => {
    const gestures = new Map();
    const gesture = makeGesture();
    tryStartGesture(gestures, 1, gesture);
    const ended = endGestureTracking(gestures, 1);
    expect(ended).toBe(gesture);
    expect(gestures.size).toBe(0);
  });

  it('is a no-op for a pointer that is not tracked, leaving the active gesture untouched', () => {
    const gestures = new Map();
    const gesture = makeGesture();
    tryStartGesture(gestures, 1, gesture);
    const ended = endGestureTracking(gestures, 2); // unrelated second finger lifting
    expect(ended).toBeUndefined();
    expect(gestures.size).toBe(1);
    expect(gestures.get(1)).toBe(gesture);
  });
});

describe('multi-pointer isolation (end-to-end over the three primitives)', () => {
  it('a second concurrent touch can never observe or corrupt the first gesture', () => {
    const gestures = new Map();
    const first = makeGesture(0, 0);
    expect(tryStartGesture(gestures, 1, first)).toBe(true);

    // A second finger touches down, moves, and lifts — none of it should
    // affect pointer 1's in-progress gesture.
    expect(tryStartGesture(gestures, 2, makeGesture(100, 100))).toBe(false);
    recordGestureMove(gestures, 2, 150, 150);
    expect(endGestureTracking(gestures, 2)).toBeUndefined();

    // Pointer 1's gesture is exactly as it was.
    recordGestureMove(gestures, 1, 5, 5);
    expect(gestures.get(1)).toMatchObject({ lastX: 5, lastY: 5 });

    const ended = endGestureTracking(gestures, 1);
    expect(ended).toMatchObject({ lastX: 5, lastY: 5, startX: 0, startY: 0 });
    expect(gestures.size).toBe(0);
  });
});

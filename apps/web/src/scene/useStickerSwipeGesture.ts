import { useMemo, useRef, type RefObject } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Move } from 'cube-engine';
import { pickSwipeDirection3D, resolveSwipe, type ScreenPoint } from '../input/resolveSwipe';
import { faceGrid, type Face, type Vec3 } from './cubeGeometry';

/** Minimal structural shape needed from drei's OrbitControls ref. */
export interface OrbitControlsLike {
  enabled: boolean;
}

const DRAG_THRESHOLD_PX = 10;

interface GestureState {
  readonly face: Face;
  readonly position: Vec3;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
}

/**
 * Gestures keyed by the `pointerId` that started them. Phase 3 supports
 * exactly one active gesture at a time (no simultaneous face turns), but
 * storage is keyed by pointerId — not a single mutable slot — specifically
 * so a later phase adding real multi-touch (e.g. one finger orbiting the
 * camera while another turns a face) only needs to relax `tryStartGesture`'s
 * admission rule below; the tracking/isolation mechanism itself already
 * generalizes to N concurrent entries without redesign.
 */
type GestureMap = Map<number, GestureState>;

/**
 * Registers a new gesture for `pointerId`, unless a *different* gesture is
 * already active — Phase 3 has no concept of concurrent gestures, so a
 * second touch while one is in progress is ignored outright (not merged
 * into, and not replacing, the first) rather than corrupting it. Returns
 * whether the gesture was actually started.
 */
export function tryStartGesture(
  gestures: GestureMap,
  pointerId: number,
  gesture: GestureState,
): boolean {
  if (gestures.size > 0) return false;
  gestures.set(pointerId, gesture);
  return true;
}

/** No-ops for any pointerId other than the one that started the tracked gesture. */
export function recordGestureMove(
  gestures: GestureMap,
  pointerId: number,
  x: number,
  y: number,
): void {
  const gesture = gestures.get(pointerId);
  if (!gesture) return;
  gesture.lastX = x;
  gesture.lastY = y;
}

/** No-ops (returns undefined) for any pointerId not currently tracked. */
export function endGestureTracking(
  gestures: GestureMap,
  pointerId: number,
): GestureState | undefined {
  const gesture = gestures.get(pointerId);
  if (!gesture) return undefined;
  gestures.delete(pointerId);
  return gesture;
}

/**
 * Touch/mouse sticker-swipe gesture recognition (ARCHITECTURE.md §7).
 * Lives in `scene/` because it needs the R3F camera (via `useThree`) to
 * project candidate swipe directions into screen space, but it never
 * touches the cube store itself — it only calls the `onMove` callback
 * prop, exactly like `CubieMesh`'s `onStickerPointerDown` only reports
 * geometry. The actual `dispatchMove` call happens wherever the caller
 * (outside `scene/`) supplies `onMove` from, preserving "the renderer is a
 * pure observer" (§5).
 *
 * On a sticker pointerdown, orbiting is disabled immediately (via a direct,
 * synchronous mutation of the OrbitControls instance through a ref) and
 * only re-enabled once the last tracked gesture ends. This is provably
 * safe regardless of native-listener registration order between this
 * handler and OrbitControls' own pointerdown listener (verified by reading
 * the installed `three-stdlib` OrbitControls source, matching this
 * project's pinned `three` version): OrbitControls only ever mutates the
 * camera from its `pointermove` handler, which checks `this.enabled` before
 * doing anything, and its `pointerdown` handler — even in the worst case
 * where it runs before this one — only records a start reference point, no
 * camera mutation. Since this handler's `enabled = false` write completes
 * synchronously within the same `pointerdown` dispatch that starts the
 * gesture, it is guaranteed to be in effect before the browser can ever
 * dispatch a subsequent `pointermove`. A background pointerdown (never
 * routed through this hook at all, since it only wires into `CubieMesh`)
 * continues to reach OrbitControls directly, unaffected by any of this.
 */
export function useStickerSwipeGesture(
  onMove: (move: Move) => void,
  orbitControlsRef: RefObject<OrbitControlsLike | null>,
): (face: Face, position: Vec3, event: ThreeEvent<PointerEvent>) => void {
  const { camera, gl } = useThree();
  const gesturesRef = useRef<GestureMap>(new Map());
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  return useMemo(() => {
    function projectToScreen(world: Vec3): ScreenPoint {
      const ndc = new THREE.Vector3(world.x, world.y, world.z).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + (ndc.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (1 - (ndc.y * 0.5 + 0.5)) * rect.height,
      };
    }

    function stopListeningIfIdle(): void {
      if (gesturesRef.current.size > 0) return;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
    }

    function resolveAndDispatch(gesture: GestureState): void {
      const dx = gesture.lastX - gesture.startX;
      const dy = gesture.lastY - gesture.startY;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return; // a tap, not a swipe

      const grid = faceGrid(gesture.face);
      const swipeDir = pickSwipeDirection3D(grid, gesture.position, { dx, dy }, projectToScreen);
      const move = resolveSwipe(grid.normal, gesture.position, swipeDir);
      if (move) onMoveRef.current(move);
    }

    function handlePointerMove(event: PointerEvent): void {
      recordGestureMove(gesturesRef.current, event.pointerId, event.clientX, event.clientY);
    }

    function handlePointerUp(event: PointerEvent): void {
      const gesture = endGestureTracking(gesturesRef.current, event.pointerId);
      stopListeningIfIdle();
      if (gesture) resolveAndDispatch(gesture);
    }

    return (face, position, event) => {
      const { pointerId, clientX, clientY } = event.nativeEvent;
      const gesture: GestureState = {
        face,
        position,
        startX: clientX,
        startY: clientY,
        lastX: clientX,
        lastY: clientY,
      };
      const started = tryStartGesture(gesturesRef.current, pointerId, gesture);
      if (!started) return; // a gesture is already in progress on another pointer

      if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    };
  }, [camera, gl, orbitControlsRef]);
}

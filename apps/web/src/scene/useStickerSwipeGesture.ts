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
 * synchronous mutation of the OrbitControls instance through a ref — not a
 * React state round-trip, so there's no timing race with OrbitControls'
 * own native pointerdown listener seeing a stale `enabled` value) and only
 * re-enabled once the gesture ends, so a sticker-started drag never also
 * orbits the camera. A background pointerdown (never routed through this
 * hook at all, since it only wires into `CubieMesh`) continues to reach
 * OrbitControls directly, unaffected by any of this.
 */
export function useStickerSwipeGesture(
  onMove: (move: Move) => void,
  orbitControlsRef: RefObject<OrbitControlsLike | null>,
): (face: Face, position: Vec3, event: ThreeEvent<PointerEvent>) => void {
  const { camera, gl } = useThree();
  const gestureRef = useRef<GestureState | null>(null);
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

    function endGesture(): void {
      const gesture = gestureRef.current;
      gestureRef.current = null;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      if (orbitControlsRef.current) orbitControlsRef.current.enabled = true;
      if (!gesture) return;

      const dx = gesture.lastX - gesture.startX;
      const dy = gesture.lastY - gesture.startY;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return; // a tap, not a swipe

      const grid = faceGrid(gesture.face);
      const swipeDir = pickSwipeDirection3D(grid, gesture.position, { dx, dy }, projectToScreen);
      const move = resolveSwipe(grid.normal, gesture.position, swipeDir);
      if (move) onMoveRef.current(move);
    }

    function handlePointerMove(event: PointerEvent): void {
      const gesture = gestureRef.current;
      if (!gesture) return;
      gesture.lastX = event.clientX;
      gesture.lastY = event.clientY;
    }

    function handlePointerUp(): void {
      endGesture();
    }

    return (face, position, event) => {
      // A new sticker touch while one is already tracked (e.g. a second
      // finger) replaces it rather than stacking gestures.
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);

      const { clientX, clientY } = event.nativeEvent;
      gestureRef.current = {
        face,
        position,
        startX: clientX,
        startY: clientY,
        lastX: clientX,
        lastY: clientY,
      };
      if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    };
  }, [camera, gl, orbitControlsRef]);
}

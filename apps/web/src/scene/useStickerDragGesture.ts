import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Move, MoveBase } from 'cube-engine';
import { pickSwipeDirection3D, resolveSwipe, type ScreenPoint } from '../input/resolveSwipe';
import { useCubeStore } from '../store/cubeStore';
import {
  faceGrid,
  moveAffectsPosition,
  moveAxis,
  type Axis,
  type Face,
  type Vec3,
} from './cubeGeometry';
import {
  angleAtPointOnAxis,
  clampLiveAngle,
  commitMove,
  decideDragCommit,
  normalizeAngleDelta,
} from './dragTurn';
import { setPendingTurnStartAngle } from './turnHandoff';
import type { ActiveLayer } from './useTurnAnimation';

/** Minimal structural shape needed from drei's OrbitControls ref. */
export interface OrbitControlsLike {
  enabled: boolean;
}

const DRAG_LOCK_THRESHOLD_PX = 10;
const SPRING_BACK_DURATION_MS = 120;
const AXIS_UNIT: Record<Axis, THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

interface PendingTouch {
  readonly face: Face;
  readonly position: Vec3;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
}

interface LockedGesture {
  readonly pointerId: number;
  readonly base: MoveBase;
  readonly axis: Axis;
  readonly plane: THREE.Plane;
  readonly startPlaneAngle: number;
  readonly affects: (p: Vec3) => boolean;
  lastX: number;
  lastY: number;
  liveAngle: number;
  prevTimeMs: number;
  velocity: number;
}

interface SpringBack {
  readonly axis: Axis;
  readonly affects: (p: Vec3) => boolean;
  readonly fromAngle: number;
  elapsedMs: number;
}

export interface StickerDragGestureResult {
  /** Sticker pointerdown handler — wire to CubieMesh's onStickerPointerDown, same as the old hook. */
  readonly onStickerPointerDown: (
    face: Face,
    position: Vec3,
    event: ThreeEvent<PointerEvent>,
  ) => void;
  /** Non-null while a drag is actively rotating a layer (live-follow) or springing back — Cube.tsx renders this in place of the moveLog-driven animation whenever it's set. React state (not a ref): Cube.tsx's own effect needs to react to this *changing*, exactly like useTurnAnimation's activeLayer — but it only changes at gesture start/end, never once per frame (the continuously-changing angle itself is liveAngleRef, a plain ref, per ARCHITECTURE.md §5). */
  readonly liveLayer: ActiveLayer | null;
  readonly liveAngleRef: React.MutableRefObject<number>;
}

/**
 * Continuous "grab and follow" touch/mouse interaction (Foundation
 * Completion Pass — see docs/DECISIONS.md for the full design writeup and
 * apps/web/README.md's touch section). Replaces the old discrete
 * classify-at-release model (`useStickerSwipeGesture.ts`) with a model
 * that tracks the pointer continuously on the touched layer's own rotation
 * plane (raycast + plane-intersection, not raw 2D screen deltas — robust
 * to perspective at off-center drag positions) and renders a live 1:1
 * rotation of that layer for the entire gesture:
 *
 * 1. **Pointerdown** on a sticker records the touched face/cubie position
 *    but doesn't commit to anything yet (a tap shouldn't lock out orbit).
 * 2. Once the drag crosses a small pixel threshold, the swipe direction is
 *    classified exactly as before (`pickSwipeDirection3D` +
 *    `resolveSwipe`, reused only for its axis/base selection — see the
 *    `resolveSwipe` doc comment for why that selection is itself now pure
 *    sign-based, not scored) — but only if this is still the *only* active
 *    pointer (see the finger-count gating below). This "layer" decision
 *    locks for the rest of the gesture.
 * 3. From then on, every frame raycasts the current pointer position onto
 *    the plane perpendicular to the locked axis, passing through the
 *    touched layer, and converts the intersection to a signed angle
 *    (`dragTurn.ts`'s `angleAtPointOnAxis`) — this *is* the live rotation
 *    angle, clamped to a quarter turn, no scoring or classification
 *    involved (Foundation Completion Pass: "resolve direction purely from
 *    drag sign").
 * 4. On release, `decideDragCommit` (pure, unit-tested) decides commit vs.
 *    spring-back from the final angle and recent angular velocity (a fast
 *    flick commits even with little visible rotation yet, matching how a
 *    real cube responds). A commit dispatches the resolved move via
 *    `onMove` (the caller's `dispatchMoveFromInput`, keeping this file a
 *    pure store observer — ARCHITECTURE.md §5) and records a
 *    `turnHandoff.ts` entry so the settle animation continues from the
 *    live angle instead of snapping back to 0. A non-commit springs the
 *    layer back to 0 over a short local tween — never touching the store.
 *
 * **Two-finger orbit, one-finger cube manipulation:** a window-level
 * pointer count (a plain ref, never React state — it only ever feeds an
 * imperative `OrbitControls.enabled` toggle) tracks how many pointers are
 * currently down, via one `pointerdown` listener attached for the
 * component's lifetime (`useEffect`, not tied to any single gesture). The
 * sticker-drag "lock" step above only actually commits (disabling
 * `OrbitControls`) if exactly one pointer is active at that moment; if a
 * *second* pointer joins after a gesture is already locked, the gesture is
 * cancelled (springs back, no move) and orbit is re-enabled immediately,
 * handing the two-finger gesture to `OrbitControls`' own native touch
 * handling (`CubeScene.tsx` configures both one- and two-finger touch to
 * orbit identically, so a lone background finger and a two-finger gesture
 * behave the same way — only a finger that lands *on a sticker* is ever a
 * candidate for cube manipulation, and only when it's alone). This
 * replaces the old "disable orbit on any sticker pointerdown regardless of
 * finger count" rule, which is also what previously let a *blocked* swipe
 * eat the whole orbit gesture along with it.
 */
export function useStickerDragGesture(
  onMove: (move: Move) => void,
  orbitControlsRef: RefObject<OrbitControlsLike | null>,
): StickerDragGestureResult {
  const { camera, gl } = useThree();
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const pendingRef = useRef<Map<number, PendingTouch>>(new Map());
  const lockedRef = useRef<LockedGesture | null>(null);
  const springBackRef = useRef<SpringBack | null>(null);
  const activePointerCountRef = useRef(0);
  const liveAngleRef = useRef(0);
  const raycasterRef = useRef(new THREE.Raycaster());

  const [liveLayer, setLiveLayer] = useState<ActiveLayer | null>(null);

  function raycastAngleOnPlane(
    clientX: number,
    clientY: number,
    plane: THREE.Plane,
    axis: Axis,
  ): number | null {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycasterRef.current.setFromCamera(ndc, camera);
    const hit = new THREE.Vector3();
    if (!raycasterRef.current.ray.intersectPlane(plane, hit)) return null;
    // A hit essentially on the axis line itself has no well-defined angle
    // (atan2 near the origin is numerically unstable) — ignore this
    // sample; the next frame's pointer position will very likely be off
    // -axis again, and one skipped frame is imperceptible.
    const radius =
      axis === 'x'
        ? Math.hypot(hit.y, hit.z)
        : axis === 'y'
          ? Math.hypot(hit.z, hit.x)
          : Math.hypot(hit.x, hit.y);
    if (radius < 1e-4) return null;
    return angleAtPointOnAxis(axis, { x: hit.x, y: hit.y, z: hit.z });
  }

  function endGesture(reEnableOrbit: boolean): void {
    lockedRef.current = null;
    pendingRef.current.clear();
    if (reEnableOrbit && orbitControlsRef.current) orbitControlsRef.current.enabled = true;
  }

  function startSpringBack(): void {
    const locked = lockedRef.current;
    if (!locked) return;
    springBackRef.current = {
      axis: locked.axis,
      affects: locked.affects,
      fromAngle: locked.liveAngle,
      elapsedMs: 0,
    };
    endGesture(true);
    // liveLayer stays set (same axis/affects) through the spring-back —
    // cleared only once the tween finishes, in the useFrame loop below.
  }

  function commitGesture(): void {
    const locked = lockedRef.current;
    if (!locked) return;
    const decision = decideDragCommit(locked.base, {
      angle: locked.liveAngle,
      velocity: locked.velocity,
    });
    const move = commitMove(locked.base, decision);
    if (!move) {
      startSpringBack();
      return;
    }
    // Recorded before dispatch so the very next useTurnAnimation dequeue
    // (which will be this move, seq === current nextSeq) picks it up —
    // see turnHandoff.ts.
    setPendingTurnStartAngle(useCubeStore.getState().nextSeq, locked.liveAngle);
    endGesture(true);
    setLiveLayer(null); // hand rendering off to useTurnAnimation immediately
    onMoveRef.current(move);
  }

  // One persistent finger-count tracker for the component's lifetime —
  // NOT tied to any single gesture, so a second finger landing anywhere
  // (including off the cube entirely) is always seen.
  useEffect(() => {
    function handlePointerDown(): void {
      activePointerCountRef.current += 1;
      if (activePointerCountRef.current > 1 && lockedRef.current) {
        startSpringBack();
      }
    }
    function handlePointerUp(): void {
      activePointerCountRef.current = Math.max(0, activePointerCountRef.current - 1);
    }
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
    // Deliberately mount-once ([]): startSpringBack reads only refs/state
    // setters that stay stable across renders; re-subscribing every render
    // would defeat the point of attaching this listener once for the
    // component's lifetime (this project's ESLint config doesn't enable
    // react-hooks/exhaustive-deps, so no suppression comment is needed).
  }, []);

  useFrame((_, delta) => {
    const deltaMs = delta * 1000;

    const locked = lockedRef.current;
    if (locked) {
      const angle = raycastAngleOnPlane(locked.lastX, locked.lastY, locked.plane, locked.axis);
      if (angle !== null) {
        const rawDelta = normalizeAngleDelta(angle - locked.startPlaneAngle);
        const clamped = clampLiveAngle(rawDelta);
        const dt = Math.max(1, deltaMs); // guard against a 0ms frame delta
        locked.velocity = (clamped - locked.liveAngle) / dt;
        locked.liveAngle = clamped;
        locked.prevTimeMs += deltaMs;
        liveAngleRef.current = clamped;
      }
      return;
    }

    const springBack = springBackRef.current;
    if (springBack) {
      springBack.elapsedMs += deltaMs;
      const progress = Math.min(1, springBack.elapsedMs / SPRING_BACK_DURATION_MS);
      liveAngleRef.current = springBack.fromAngle * (1 - progress);
      if (progress >= 1) {
        springBackRef.current = null;
        setLiveLayer(null);
      }
    }
  });

  const handlers = useMemo(() => {
    function projectToScreen(world: Vec3): ScreenPoint {
      const ndc = new THREE.Vector3(world.x, world.y, world.z).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + (ndc.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (1 - (ndc.y * 0.5 + 0.5)) * rect.height,
      };
    }

    function lockGesture(pointerId: number, touch: PendingTouch): void {
      const dx = touch.lastX - touch.startX;
      const dy = touch.lastY - touch.startY;
      if (Math.hypot(dx, dy) < DRAG_LOCK_THRESHOLD_PX) return; // not past the tap/drag threshold yet

      pendingRef.current.delete(pointerId);

      // A second finger joined before this drag locked in — defer to
      // orbit entirely (never disable it), matching "two-finger touch
      // orbits" regardless of where either finger started.
      if (activePointerCountRef.current > 1) return;

      const grid = faceGrid(touch.face);
      const swipeDir = pickSwipeDirection3D(grid, touch.position, { dx, dy }, projectToScreen);
      const resolved = resolveSwipe(grid.normal, touch.position, swipeDir);
      if (!resolved) return; // degenerate input only (see resolveSwipe's doc comment)

      const axis = moveAxis(resolved.base);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        AXIS_UNIT[axis],
        new THREE.Vector3(touch.position.x, touch.position.y, touch.position.z),
      );
      const startPlaneAngle = raycastAngleOnPlane(touch.lastX, touch.lastY, plane, axis) ?? 0;
      const affects = (p: Vec3) => moveAffectsPosition(resolved.base, p);

      lockedRef.current = {
        pointerId,
        base: resolved.base,
        axis,
        plane,
        startPlaneAngle,
        affects,
        lastX: touch.lastX,
        lastY: touch.lastY,
        liveAngle: 0,
        prevTimeMs: 0,
        velocity: 0,
      };
      liveAngleRef.current = 0;
      if (orbitControlsRef.current) orbitControlsRef.current.enabled = false;
      setLiveLayer({ axis, affects });
    }

    function handleWindowPointerMove(event: PointerEvent): void {
      const pending = pendingRef.current.get(event.pointerId);
      if (pending) {
        pending.lastX = event.clientX;
        pending.lastY = event.clientY;
        lockGesture(event.pointerId, pending);
        return;
      }
      const locked = lockedRef.current;
      if (locked && locked.pointerId === event.pointerId) {
        locked.lastX = event.clientX;
        locked.lastY = event.clientY;
      }
    }

    function detachTransientListeners(): void {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    }

    function endPointer(pointerId: number): void {
      pendingRef.current.delete(pointerId);
      const locked = lockedRef.current;
      if (locked && locked.pointerId === pointerId) {
        commitGesture();
      }
      if (pendingRef.current.size === 0 && !lockedRef.current) {
        detachTransientListeners();
      }
    }

    function handleWindowPointerUp(event: PointerEvent): void {
      endPointer(event.pointerId);
    }

    function onStickerPointerDown(
      face: Face,
      position: Vec3,
      event: ThreeEvent<PointerEvent>,
    ): void {
      const { pointerId, clientX, clientY } = event.nativeEvent;
      pendingRef.current.set(pointerId, {
        face,
        position,
        startX: clientX,
        startY: clientY,
        lastX: clientX,
        lastY: clientY,
      });
      window.addEventListener('pointermove', handleWindowPointerMove);
      window.addEventListener('pointerup', handleWindowPointerUp);
      window.addEventListener('pointercancel', handleWindowPointerUp);
    }

    return { onStickerPointerDown };
    // `liveLayer` is deliberately not a dependency: these closures only
    // ever read its setter (stable) and mutable refs, never the value
    // itself — including it would tear down and reattach the transient
    // per-gesture window listeners every time a gesture locks/unlocks.
  }, [camera, gl, orbitControlsRef]);

  // liveLayer/liveAngleRef are returned fresh each render, independent of
  // the memo above — liveLayer is plain useState (its current value is
  // exactly what callers should see), and liveAngleRef is a stable ref
  // object (same identity every render regardless).
  return { onStickerPointerDown: handlers.onStickerPointerDown, liveLayer, liveAngleRef };
}

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type { Group } from 'three';
import { serialize } from 'cube-engine';
import { useCubeTheme } from '../theme/ThemeContext';
import { buildCubieMaterials, disposeCubieMaterials, CubieMesh } from './CubieMesh';
import { cubiesFromFacelets, rotateAboutAxis, type Face, type Vec3 } from './cubeGeometry';
import { useTurnAnimation, type ActiveLayer } from './useTurnAnimation';

function cubieKey(position: Vec3): string {
  return `${position.x},${position.y},${position.z}`;
}

interface CubeProps {
  /** See CubieMesh's prop of the same name — forwarded per-cubie with its position. */
  readonly onStickerPointerDown?: (
    face: Face,
    position: Vec3,
    event: ThreeEvent<PointerEvent>,
  ) => void;
  /**
   * A live touch/mouse drag gesture's layer + continuously-updating angle
   * (`useStickerDragGesture.ts`, Foundation Completion Pass), rendered
   * independently of and simultaneously with the moveLog-driven animation
   * below — the two sources affect disjoint cubies in the overwhelmingly
   * common case (a drag on one layer, a keyboard/gamepad move on another),
   * so both are simply applied every frame rather than one being chosen
   * over the other. Undefined/null when no drag is in progress.
   */
  readonly liveLayer?: ActiveLayer | null;
  readonly liveAngleRef?: MutableRefObject<number>;
}

/**
 * Pure observer of the store (ARCHITECTURE.md §5): reads `displayState`/
 * `activeLayer` from useTurnAnimation and renders it. Never calls
 * applyMove/applyAlg or writes to any store — grep + ESLint enforce this
 * for the whole scene directory (Phase 2 checklist).
 */
export function Cube({ onStickerPointerDown, liveLayer, liveAngleRef }: CubeProps) {
  const { theme } = useCubeTheme();
  const { displayState, activeLayer, angleRef } = useTurnAnimation();

  const facelets = useMemo(() => serialize(displayState), [displayState]);
  const cubies = useMemo(() => cubiesFromFacelets(facelets), [facelets]);

  const materials = useMemo(() => buildCubieMaterials(theme), [theme]);
  useEffect(() => () => disposeCubieMaterials(materials), [materials]);

  const groupsRef = useRef(new Map<string, Group>());

  // Settle every cubie not currently animating (by either source) to its
  // exact base transform.
  useEffect(() => {
    for (const cubie of cubies) {
      const affected =
        (activeLayer && activeLayer.affects(cubie.position)) ||
        (liveLayer && liveLayer.affects(cubie.position));
      if (affected) continue;
      const group = groupsRef.current.get(cubieKey(cubie.position));
      if (!group) continue;
      group.position.set(cubie.position.x, cubie.position.y, cubie.position.z);
      group.rotation.set(0, 0, 0);
    }
  }, [cubies, activeLayer, liveLayer]);

  useFrame(() => {
    if (liveLayer && liveAngleRef) {
      const angle = liveAngleRef.current;
      for (const cubie of cubies) {
        if (!liveLayer.affects(cubie.position)) continue;
        const group = groupsRef.current.get(cubieKey(cubie.position));
        if (!group) continue;
        const { x, y, z } = rotateAboutAxis(cubie.position, liveLayer.axis, angle);
        group.position.set(x, y, z);
        group.rotation.set(0, 0, 0);
        group.rotation[liveLayer.axis] = angle;
      }
    }

    if (activeLayer) {
      const angle = angleRef.current;
      for (const cubie of cubies) {
        if (!activeLayer.affects(cubie.position)) continue;
        const group = groupsRef.current.get(cubieKey(cubie.position));
        if (!group) continue;

        const { x, y, z } = rotateAboutAxis(cubie.position, activeLayer.axis, angle);
        group.position.set(x, y, z);
        group.rotation.set(0, 0, 0);
        group.rotation[activeLayer.axis] = angle;
      }
    }
  });

  return (
    <group>
      {cubies.map((cubie) => (
        <CubieMesh
          key={cubieKey(cubie.position)}
          cubie={cubie}
          materials={materials}
          groupRef={(node) => {
            const key = cubieKey(cubie.position);
            if (node) groupsRef.current.set(key, node);
            else groupsRef.current.delete(key);
          }}
          onStickerPointerDown={(face, event) =>
            onStickerPointerDown?.(face, cubie.position, event)
          }
        />
      ))}
    </group>
  );
}

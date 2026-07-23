import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { serialize } from 'cube-engine';
import { useCubeTheme } from '../theme/ThemeContext';
import { buildCubieMaterials, disposeCubieMaterials, CubieMesh } from './CubieMesh';
import { cubiesFromFacelets, type Vec3 } from './cubeGeometry';
import { useTurnAnimation } from './useTurnAnimation';

function cubieKey(position: Vec3): string {
  return `${position.x},${position.y},${position.z}`;
}

/**
 * Pure observer of the store (ARCHITECTURE.md §5): reads `displayState`/
 * `activeLayer` from useTurnAnimation and renders it. Never calls
 * applyMove/applyAlg or writes to any store — grep + ESLint enforce this
 * for the whole scene directory (Phase 2 checklist).
 */
export function Cube() {
  const { theme } = useCubeTheme();
  const { displayState, activeLayer, angleRef } = useTurnAnimation();

  const facelets = useMemo(() => serialize(displayState), [displayState]);
  const cubies = useMemo(() => cubiesFromFacelets(facelets), [facelets]);

  const materials = useMemo(() => buildCubieMaterials(theme), [theme]);
  useEffect(() => () => disposeCubieMaterials(materials), [materials]);

  const groupsRef = useRef(new Map<string, Group>());

  // Settle every cubie not currently animating to its exact base transform.
  useEffect(() => {
    for (const cubie of cubies) {
      if (activeLayer && activeLayer.affects(cubie.position)) continue;
      const group = groupsRef.current.get(cubieKey(cubie.position));
      if (!group) continue;
      group.position.set(cubie.position.x, cubie.position.y, cubie.position.z);
      group.rotation.set(0, 0, 0);
    }
  }, [cubies, activeLayer]);

  useFrame(() => {
    if (!activeLayer) return;
    const angle = angleRef.current;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const cubie of cubies) {
      if (!activeLayer.affects(cubie.position)) continue;
      const group = groupsRef.current.get(cubieKey(cubie.position));
      if (!group) continue;

      const { x, y, z } = cubie.position;
      let nx = x;
      let ny = y;
      let nz = z;
      // Standard right-hand-rule rotation about the move's axis, cyclically
      // permuted (matches packages/cube-engine/README.md §6's convention).
      if (activeLayer.axis === 'x') {
        ny = y * cos - z * sin;
        nz = y * sin + z * cos;
      } else if (activeLayer.axis === 'y') {
        nz = z * cos - x * sin;
        nx = z * sin + x * cos;
      } else {
        nx = x * cos - y * sin;
        ny = x * sin + y * cos;
      }
      group.position.set(nx, ny, nz);
      group.rotation.set(0, 0, 0);
      group.rotation[activeLayer.axis] = angle;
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
        />
      ))}
    </group>
  );
}

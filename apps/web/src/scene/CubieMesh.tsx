import { useMemo } from 'react';
import * as THREE from 'three';
import type { CubeTheme } from '../theme/types';
import type { Cubie, Face } from './cubeGeometry';

const CUBIE_SIZE = 0.94;
// One geometry instance for the app's lifetime, reused by all 26 cubies
// (ARCHITECTURE.md §5: Three.js resources created once and reused).
const SHARED_GEOMETRY = new THREE.BoxGeometry(CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE);

// THREE.BoxGeometry's 6 fixed material groups, in order: +x, -x, +y, -y, +z, -z.
const MATERIAL_FACE_ORDER: readonly Face[] = ['R', 'L', 'U', 'D', 'F', 'B'];

export interface CubieMaterials {
  readonly sticker: ReadonlyMap<Face, THREE.MeshPhysicalMaterial>;
  readonly plastic: THREE.MeshPhysicalMaterial;
}

export function buildCubieMaterials(theme: CubeTheme): CubieMaterials {
  const sticker = new Map<Face, THREE.MeshPhysicalMaterial>();
  for (const face of MATERIAL_FACE_ORDER) {
    sticker.set(
      face,
      new THREE.MeshPhysicalMaterial({
        color: theme.stickerColors[face],
        roughness: theme.material.roughness,
        metalness: theme.material.metalness,
        clearcoat: theme.material.clearcoat,
        clearcoatRoughness: theme.material.clearcoatRoughness,
      }),
    );
  }
  const plastic = new THREE.MeshPhysicalMaterial({
    color: theme.plasticColor,
    roughness: theme.material.roughness,
    metalness: theme.material.metalness,
  });
  return { sticker, plastic };
}

export function disposeCubieMaterials(materials: CubieMaterials): void {
  materials.sticker.forEach((m) => m.dispose());
  materials.plastic.dispose();
}

interface CubieMeshProps {
  readonly cubie: Cubie;
  readonly materials: CubieMaterials;
  readonly groupRef: (node: THREE.Group | null) => void;
}

export function CubieMesh({ cubie, materials, groupRef }: CubieMeshProps) {
  const materialArray = useMemo(() => {
    const byFace = new Map(cubie.stickers.map((s) => [s.face, s.color]));
    return MATERIAL_FACE_ORDER.map((face) => {
      const color = byFace.get(face);
      return color ? materials.sticker.get(color)! : materials.plastic;
    });
  }, [cubie, materials]);

  return (
    <group ref={groupRef} position={[cubie.position.x, cubie.position.y, cubie.position.z]}>
      <mesh geometry={SHARED_GEOMETRY} material={materialArray} />
    </group>
  );
}

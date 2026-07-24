import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import type { Move } from 'cube-engine';
import { useCubeTheme } from '../theme/ThemeContext';
import { Cube } from './Cube';
import { useStickerSwipeGesture, type OrbitControlsLike } from './useStickerSwipeGesture';

interface CubeSceneProps {
  /** See useStickerSwipeGesture's doc comment for why this is a callback prop, not a store dispatch. */
  readonly onStickerMove?: (move: Move) => void;
}

function noop(): void {
  // Default when no caller-supplied onStickerMove exists (e.g. in tests
  // that render CubeScene without wiring input) — a sticker swipe still
  // resolves and this still gets called, it just has nothing to do.
}

interface CubeAndOrbitProps {
  readonly onStickerMove: (move: Move) => void;
}

/**
 * `useStickerSwipeGesture` calls R3F's `useThree()` (it needs the camera
 * to project swipe directions into screen space), which only works from a
 * component rendered *inside* `<Canvas>` — this thin wrapper exists solely
 * to be that component, since `CubeScene` itself renders the `<Canvas>`
 * and can't call `useThree()` at its own top level.
 */
function CubeAndOrbit({ onStickerMove }: CubeAndOrbitProps) {
  const orbitControlsRef = useRef<OrbitControlsLike | null>(null);
  const handleStickerPointerDown = useStickerSwipeGesture(onStickerMove, orbitControlsRef);

  return (
    <>
      <Cube onStickerPointerDown={handleStickerPointerDown} />
      <OrbitControls
        ref={(instance) => {
          orbitControlsRef.current = instance;
        }}
        enablePan={false}
        minDistance={4}
        maxDistance={12}
        enableDamping
        dampingFactor={0.12}
      />
    </>
  );
}

/**
 * Dark, minimal, space-like environment (VISION.md §2.1) with soft
 * lighting for a glossy plastic look. No HDRI/texture assets — everything
 * here is procedural, so the scene never depends on a network fetch
 * (VISION.md §2.3: works offline, always).
 */
export function CubeScene({ onStickerMove }: CubeSceneProps) {
  const { theme } = useCubeTheme();

  return (
    <Canvas camera={{ position: [4, 4, 6], fov: 40 }} dpr={[1, 2]}>
      <color attach="background" args={[theme.environment.backgroundColor]} />
      <ambientLight intensity={theme.environment.ambientIntensity} />
      <directionalLight position={[5, 8, 5]} intensity={theme.environment.keyLightIntensity} />
      <directionalLight position={[-6, -3, -4]} intensity={theme.environment.fillLightIntensity} />
      {theme.environment.showStars ? (
        <Stars radius={60} depth={40} count={1500} factor={2} fade speed={0.5} />
      ) : null}
      <CubeAndOrbit onStickerMove={onStickerMove ?? noop} />
    </Canvas>
  );
}

import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { TOUCH } from 'three';
import type { Move } from 'cube-engine';
import { useCubeTheme } from '../theme/ThemeContext';
import { Cube } from './Cube';
import { useStickerDragGesture, type OrbitControlsLike } from './useStickerDragGesture';

interface CubeSceneProps {
  /** See useStickerDragGesture's doc comment for why this is a callback prop, not a store dispatch. */
  readonly onStickerMove?: (move: Move) => void;
}

function noop(): void {
  // Default when no caller-supplied onStickerMove exists (e.g. in tests
  // that render CubeScene without wiring input) — a committed drag still
  // resolves and this still gets called, it just has nothing to do.
}

interface CubeAndOrbitProps {
  readonly onStickerMove: (move: Move) => void;
}

/**
 * `useStickerDragGesture` calls R3F's `useThree()` (it needs the camera
 * to raycast pointer positions onto a rotation plane), which only works
 * from a component rendered *inside* `<Canvas>` — this thin wrapper exists
 * solely to be that component, since `CubeScene` itself renders the
 * `<Canvas>` and can't call `useThree()` at its own top level.
 */
function CubeAndOrbit({ onStickerMove }: CubeAndOrbitProps) {
  const orbitControlsRef = useRef<OrbitControlsLike | null>(null);
  const { onStickerPointerDown, liveLayer, liveAngleRef } = useStickerDragGesture(
    onStickerMove,
    orbitControlsRef,
  );

  return (
    <>
      <Cube
        onStickerPointerDown={onStickerPointerDown}
        liveLayer={liveLayer}
        liveAngleRef={liveAngleRef}
      />
      <OrbitControls
        ref={(instance) => {
          orbitControlsRef.current = instance;
        }}
        enablePan={false}
        minDistance={4}
        maxDistance={12}
        enableDamping
        dampingFactor={0.12}
        // One finger and two fingers orbit identically (Foundation
        // Completion Pass: "two-finger touch orbits the camera"), matching
        // the existing one-finger-on-background behavior rather than
        // drei's default two-finger = dolly+pan. useStickerDragGesture.ts
        // is what keeps a *single* finger on a sticker from also orbiting
        // (by disabling this control entirely while that gesture is
        // locked) — this prop only governs what happens once orbit is
        // actually enabled.
        touches={{ ONE: TOUCH.ROTATE, TWO: TOUCH.ROTATE }}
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

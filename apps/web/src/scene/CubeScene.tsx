import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { useCubeTheme } from '../theme/ThemeContext';
import { Cube } from './Cube';

/**
 * Dark, minimal, space-like environment (VISION.md §2.1) with soft
 * lighting for a glossy plastic look. No HDRI/texture assets — everything
 * here is procedural, so the scene never depends on a network fetch
 * (VISION.md §2.3: works offline, always).
 */
export function CubeScene() {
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
      <Cube />
      <OrbitControls
        enablePan={false}
        minDistance={4}
        maxDistance={12}
        enableDamping
        dampingFactor={0.12}
      />
    </Canvas>
  );
}

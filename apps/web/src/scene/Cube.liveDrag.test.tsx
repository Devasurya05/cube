import { afterEach, describe, expect, it } from 'vitest';
import { act, create } from '@react-three/test-renderer';
import { createSolvedState, serialize } from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { ThemeProvider } from '../theme/ThemeContext';
import { Cube } from './Cube';
import { cubiesFromFacelets, rotateAboutAxis, type Vec3 } from './cubeGeometry';
import type { ActiveLayer } from './useTurnAnimation';

/**
 * Exercises `Cube.tsx`'s liveLayer/liveAngleRef rendering path directly —
 * the piece of the Foundation Completion Pass touch redesign
 * (`scene/useStickerDragGesture.ts`) that *is* testable in this
 * environment without raycasting or real pointer events: passing
 * liveLayer/liveAngleRef straight into `<Cube>` (exactly the props
 * `CubeAndOrbit` forwards from the gesture hook) drives the same
 * useFrame-based rendering logic a real drag would, using
 * `@react-three/test-renderer`'s manual `advanceFrames` — which, unlike a
 * real browser's requestAnimationFrame (confirmed absent in this
 * project's Browser-pane environment, docs/DECISIONS.md's Foundation
 * Completion Pass entry), works headlessly regardless of compositing.
 * What this does *not* cover: the raycasting/plane-intersection math that
 * turns a real pointer position into a live angle in the first place
 * (`useStickerDragGesture.ts` itself, environment-unverifiable) — that
 * math's *inputs* (angleAtPointOnAxis, resolveSwipe's axis/base
 * selection) are covered independently in dragTurn.test.ts/resolveSwipe.test.ts.
 */

function cubieKey(p: Vec3): string {
  return `${p.x},${p.y},${p.z}`;
}

async function mountCube(liveLayer: ActiveLayer | null, angle: number) {
  const liveAngleRef = { current: angle };
  const renderer = await create(
    <ThemeProvider>
      <Cube liveLayer={liveLayer} liveAngleRef={liveAngleRef} />
    </ThemeProvider>,
  );
  return { renderer, liveAngleRef };
}

async function advance(renderer: Awaited<ReturnType<typeof create>>, frames = 1, delta = 1 / 60) {
  await act(async () => {
    await renderer.advanceFrames(frames, delta);
  });
}

afterEach(() => {
  useCubeStore.getState().reset();
});

describe('Cube liveLayer rendering (Foundation Completion Pass drag gesture)', () => {
  it('renders an affected cubie at the exact partial rotation for the current liveAngleRef value, and leaves unaffected cubies settled', async () => {
    // R-layer (x === 1), a quarter of the way through a turn.
    const affects = (p: Vec3) => p.x === 1;
    const axis = 'x' as const;
    const angle = Math.PI / 8; // 22.5°, an arbitrary non-quarter-turn value
    const { renderer } = await mountCube({ axis, affects }, angle);
    await advance(renderer);

    const facelets = serialize(createSolvedState());
    const cubies = cubiesFromFacelets(facelets);
    const affectedCubie = cubies.find((c) => affects(c.position))!;
    const unaffectedCubie = cubies.find((c) => !affects(c.position))!;

    // Can't look up rendered groups by key (test-renderer doesn't expose
    // arbitrary userData round-tripped that way in this version) — instead
    // identify by *expected* transform: an unaffected cubie must sit
    // exactly at its lattice position with zero rotation; the affected
    // cubie must be rotated by exactly `angle` about `axis`.
    const meshes = renderer.scene.findAll((n) => n.type === 'Mesh');
    const positions = meshes.map((m) => {
      const g = m.parent!.instance;
      return { x: g.position.x, y: g.position.y, z: g.position.z, rot: g.rotation[axis] };
    });

    const expectedRotated = rotateAboutAxis(affectedCubie.position, axis, angle);
    const foundRotated = positions.some(
      (p) =>
        Math.abs(p.x - expectedRotated.x) < 1e-6 &&
        Math.abs(p.y - expectedRotated.y) < 1e-6 &&
        Math.abs(p.z - expectedRotated.z) < 1e-6 &&
        Math.abs(p.rot - angle) < 1e-6,
    );
    expect(foundRotated).toBe(true);

    const foundSettled = positions.some(
      (p) =>
        Math.abs(p.x - unaffectedCubie.position.x) < 1e-6 &&
        Math.abs(p.y - unaffectedCubie.position.y) < 1e-6 &&
        Math.abs(p.z - unaffectedCubie.position.z) < 1e-6 &&
        Math.abs(p.rot) < 1e-6,
    );
    expect(foundSettled).toBe(true);

    await renderer.unmount();
  });

  it('continuously tracks liveAngleRef as it changes across frames (the live "grab and follow" property)', async () => {
    const affects = (p: Vec3) => p.x === 1;
    const axis = 'x' as const;
    const { renderer, liveAngleRef } = await mountCube({ axis, affects }, 0);
    await advance(renderer);

    for (const angle of [0.1, 0.3, -0.2, Math.PI / 2]) {
      liveAngleRef.current = angle;
      await advance(renderer);

      const facelets = serialize(createSolvedState());
      const cubies = cubiesFromFacelets(facelets);
      const affectedCubie = cubies.find((c) => affects(c.position))!;
      const expected = rotateAboutAxis(affectedCubie.position, axis, angle);

      const meshes = renderer.scene.findAll((n) => n.type === 'Mesh');
      const found = meshes.some((m) => {
        const g = m.parent!.instance;
        return (
          Math.abs(g.position.x - expected.x) < 1e-6 &&
          Math.abs(g.position.y - expected.y) < 1e-6 &&
          Math.abs(g.position.z - expected.z) < 1e-6 &&
          Math.abs(g.rotation[axis] - angle) < 1e-6
        );
      });
      expect(found).toBe(true);
    }

    await renderer.unmount();
  });

  it('settles every cubie back to its lattice position once liveLayer becomes null (spring-back or commit-handoff completing)', async () => {
    const affects = (p: Vec3) => p.x === 1;
    const { renderer, liveAngleRef } = await mountCube({ axis: 'x', affects }, Math.PI / 6);
    await advance(renderer);

    liveAngleRef.current = 0;
    // Re-mount with liveLayer: null to simulate the gesture ending — this
    // exercises the same "settle everyone" effect the real hook's
    // setLiveLayer(null) triggers, without needing the hook itself.
    await act(async () => {
      renderer.update(
        <ThemeProvider>
          <Cube liveLayer={null} liveAngleRef={liveAngleRef} />
        </ThemeProvider>,
      );
    });
    await advance(renderer);

    const facelets = serialize(createSolvedState());
    const cubies = cubiesFromFacelets(facelets);
    for (const cubie of cubies) {
      const meshes = renderer.scene.findAll((n) => n.type === 'Mesh');
      const found = meshes.some((m) => {
        const g = m.parent!.instance;
        return (
          Math.abs(g.position.x - cubie.position.x) < 1e-6 &&
          Math.abs(g.position.y - cubie.position.y) < 1e-6 &&
          Math.abs(g.position.z - cubie.position.z) < 1e-6 &&
          Math.abs(g.rotation.x) < 1e-6 &&
          Math.abs(g.rotation.y) < 1e-6 &&
          Math.abs(g.rotation.z) < 1e-6
        );
      });
      expect(found, `cubie at ${cubieKey(cubie.position)} should be settled`).toBe(true);
    }

    await renderer.unmount();
  });
});

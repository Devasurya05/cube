import { afterEach, describe, expect, it } from 'vitest';
import { act, create } from '@react-three/test-renderer';
import type * as THREE from 'three';
import {
  createSolvedState,
  parseAlg,
  serialize,
  type MoveBase,
  type MoveSuffix,
} from 'cube-engine';
import { useCubeStore } from '../store/cubeStore';
import { useSettingsStore } from '../store/settingsStore';
import { ThemeProvider } from '../theme/ThemeContext';
import { defaultTheme } from '../theme/themes';
import { Cube } from './Cube';
import { cubiesFromFacelets, type Face } from './cubeGeometry';

const MATERIAL_FACE_ORDER: readonly Face[] = ['R', 'L', 'U', 'D', 'F', 'B'];

interface RenderedCubie {
  readonly position: { x: number; y: number; z: number };
  readonly materials: readonly THREE.MeshPhysicalMaterial[];
}

/** The "state-to-scene assertion helper" required by ROADMAP.md Phase 2. */
function readRenderedCubies(
  renderer: Awaited<ReturnType<typeof create>>,
): Map<string, RenderedCubie> {
  const meshes = renderer.scene.findAll((n) => n.type === 'Mesh');
  const byKey = new Map<string, RenderedCubie>();
  for (const meshInstance of meshes) {
    const group = meshInstance.parent!;
    const p = group.instance.position;
    const position = { x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z) };
    const materials = (meshInstance.instance as THREE.Mesh)
      .material as THREE.MeshPhysicalMaterial[];
    byKey.set(`${position.x},${position.y},${position.z}`, { position, materials });
  }
  return byKey;
}

function assertSceneMatchesState(
  renderer: Awaited<ReturnType<typeof create>>,
  facelets: string,
): void {
  const expectedCubies = cubiesFromFacelets(facelets);
  const rendered = readRenderedCubies(renderer);
  expect(rendered.size).toBe(26);

  for (const cubie of expectedCubies) {
    const key = `${cubie.position.x},${cubie.position.y},${cubie.position.z}`;
    const match = rendered.get(key);
    expect(match, `expected a rendered cubie at ${key}`).toBeDefined();

    const byFace = new Map(cubie.stickers.map((s) => [s.face, s.color]));
    MATERIAL_FACE_ORDER.forEach((face, materialIndex) => {
      const stickerColor = byFace.get(face);
      const expectedHex = (
        stickerColor ? defaultTheme.stickerColors[stickerColor] : defaultTheme.plasticColor
      )
        .replace('#', '')
        .toLowerCase();
      const actualHex = match!.materials[materialIndex]!.color.getHexString();
      expect(actualHex, `${key} face ${face}`).toBe(expectedHex);
    });
  }
}

async function mountCube() {
  return create(
    <ThemeProvider>
      <Cube />
    </ThemeProvider>,
  );
}

/**
 * `advanceFrames` invokes useFrame callbacks outside of any act() boundary
 * of its own, so React state updates made from *inside* those callbacks
 * (useTurnAnimation's setDisplayState/setActiveLayer) are scheduled but
 * never flushed to a re-render unless the call itself is wrapped in act().
 * This only matters for this synthetic test renderer — a real browser's
 * requestAnimationFrame loop flushes React 18 state updates on its own.
 */
async function advance(
  renderer: Awaited<ReturnType<typeof create>>,
  frames: number,
  delta: number,
) {
  await act(async () => {
    await renderer.advanceFrames(frames, delta);
  });
}

afterEach(async () => {
  useCubeStore.getState().reset();
  useSettingsStore.setState({ reducedMotionOverride: false, systemReducedMotion: false });
});

describe('Cube scene matches serialize() output', () => {
  it('renders exactly 26 cubies for the solved state on mount', async () => {
    const renderer = await mountCube();
    assertSceneMatchesState(renderer, serialize(createSolvedState()));
    await renderer.unmount();
  });

  const FACE_BASES: readonly MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B'];
  const SLICE_BASES: readonly MoveBase[] = ['M', 'E', 'S'];
  const ROTATION_BASES: readonly MoveBase[] = ['x', 'y', 'z'];
  const SUFFIXES: readonly MoveSuffix[] = [undefined, "'", '2'];

  for (const base of [...FACE_BASES, ...SLICE_BASES, ...ROTATION_BASES]) {
    for (const suffix of SUFFIXES) {
      const label = `${base}${suffix ?? ''}`;
      it(`single move ${label}: rendered scene matches serialize() after the turn completes`, async () => {
        useCubeStore.getState().reset();
        const renderer = await mountCube();
        await act(async () => {
          useCubeStore.getState().dispatchMove({ base, suffix });
        });
        await advance(renderer, 10, 1); // 1 move needs at most 2 frame-ticks to settle
        assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
        await renderer.unmount();
      });
    }
  }

  // ROADMAP.md Phase 2: "final sticker layout matches serialize() output for
  // 20 randomized spot-checks."
  for (let i = 0; i < 20; i++) {
    const seed = i * 7919 + 13;
    it(`randomized spot check #${i} (seed ${seed}): scrambled scene matches serialize()`, async () => {
      useCubeStore.getState().reset();
      const renderer = await mountCube();
      await act(async () => {
        useCubeStore.getState().scramble(seed, 25);
      });
      await advance(renderer, 120, 1); // 25 queued moves, ~2 frame-ticks each
      assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
      await renderer.unmount();
    });
  }

  it('reduced motion settles every queued move instantly with no in-flight rotation', async () => {
    useSettingsStore.getState().toggleReducedMotion();
    useCubeStore.getState().reset();
    const renderer = await mountCube();
    await act(async () => {
      useCubeStore.getState().scramble(99, 25);
    });
    await advance(renderer, 30, 1);
    assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
    await renderer.unmount();
  });

  it('rapid-fire: 20 moves dispatched back-to-back settle to the correct scene within a small frame budget', async () => {
    useCubeStore.getState().reset();
    const renderer = await mountCube();
    const moves = parseAlg("R U R' U' F2 D L' B R2 U2 R U R' U' F2 D L' B R2 U2");
    expect(moves).toHaveLength(20);
    await act(async () => {
      for (const move of moves) {
        useCubeStore.getState().dispatchMove(move);
      }
    });
    // Compression (ARCHITECTURE.md §5) keeps this well under 2s of animation
    // time; a generous frame budget here just proves nothing is dropped.
    await advance(renderer, 100, 1);
    assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
    await renderer.unmount();
  });

  it('ROADMAP Phase 2 rapid-fire budget: 20 moves in 200ms of real input settle within 2s of simulated frame time', async () => {
    useCubeStore.getState().reset();
    const renderer = await mountCube();
    const moves = parseAlg("R U R' U' F2 D L' B R2 U2 R U R' U' F2 D L' B R2 U2");
    expect(moves).toHaveLength(20);
    // Dispatch all 20 within one act() — the store applies them
    // synchronously (well inside the 200ms window §5 describes for input).
    await act(async () => {
      for (const move of moves) {
        useCubeStore.getState().dispatchMove(move);
      }
    });

    // Advance in realistic 60fps-sized steps, tracking simulated elapsed
    // time, until the scene actually matches the final logical state.
    const frameDeltaSeconds = 1 / 60;
    let elapsedMs = 0;
    let matched = false;
    for (let i = 0; i < 400 && !matched; i++) {
      await advance(renderer, 1, frameDeltaSeconds);
      elapsedMs += frameDeltaSeconds * 1000;
      try {
        assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
        matched = true;
      } catch {
        // not settled yet
      }
    }

    expect(matched).toBe(true);
    expect(elapsedMs).toBeLessThan(2000);
    await renderer.unmount();
  });

  it('reduced motion never renders an intermediate (in-flight) frame — the very first tick already shows the final state', async () => {
    useSettingsStore.getState().toggleReducedMotion();
    useCubeStore.getState().reset();
    const renderer = await mountCube();
    await act(async () => {
      useCubeStore.getState().dispatchMove({ base: 'R', suffix: undefined });
    });
    // A single realistic (1/60s) frame tick is enough for reduced motion to
    // fully settle — there is no 120ms/30ms interpolation window at all.
    await advance(renderer, 1, 1 / 60);
    assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
    await renderer.unmount();
  });

  it('regression: a move dispatched after reset() still animates on a persistently-mounted Cube', async () => {
    // Reproduces a real bug: reset() used to rewind the store's nextSeq to
    // 0, but useTurnAnimation's consumedSeqRef (private to this Cube
    // instance, which — unlike every other test here — stays mounted
    // across the reset) kept its old high-water mark. A move dispatched
    // right after reset() would then compare as "already consumed" and
    // silently skip its animation, snapping straight to the final state
    // instead of playing the turn. Every other test in this file mounts a
    // *fresh* Cube after reset(), which masked this entirely.
    useCubeStore.getState().reset();
    const renderer = await mountCube();

    await act(async () => {
      useCubeStore.getState().scramble(7, 25);
    });
    await advance(renderer, 120, 1); // let the scramble fully settle

    await act(async () => {
      useCubeStore.getState().reset();
    });
    await advance(renderer, 5, 1);

    await act(async () => {
      useCubeStore.getState().dispatchMove({ base: 'R', suffix: undefined });
    });

    // Advance in small, realistic steps and check whether any cubie is
    // ever caught mid-rotation (a non-integer position). A real animation
    // must show at least one such frame; an instant "mirror" snap never
    // does — that's exactly the failure mode this test guards against.
    let sawIntermediateFrame = false;
    for (let i = 0; i < 10 && !sawIntermediateFrame; i++) {
      await advance(renderer, 1, 1 / 60);
      for (const p of [...renderer.scene.findAll((n) => n.type === 'Mesh')].map(
        (m) => m.parent!.instance.position,
      )) {
        const isInteger = (v: number) => Math.abs(v - Math.round(v)) < 1e-6;
        if (!isInteger(p.x) || !isInteger(p.y) || !isInteger(p.z)) sawIntermediateFrame = true;
      }
    }
    expect(sawIntermediateFrame).toBe(true);

    await advance(renderer, 10, 1); // let it finish settling
    assertSceneMatchesState(renderer, serialize(useCubeStore.getState().cubeState));
    await renderer.unmount();
  });
});

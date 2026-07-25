import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    // ARCHITECTURE.md §6 / ROADMAP.md Phase 4: precaches the app shell so a
    // repeat visit works fully offline. Pre-approved dev dep (ARCHITECTURE.md
    // §6, "Vite PWA plugin is a pre-approved dev dep at Phase 4").
    VitePWA({
      registerType: 'autoUpdate',
      // Lets e2e/offline.spec.ts exercise real service-worker precaching
      // against `vite dev` (the E2E webServer) instead of requiring a
      // separate production-build-and-preview Playwright project just for
      // one offline test. Vite's dev server itself already requires a
      // running process, so this doesn't change what "offline" tests.
      devOptions: { enabled: true },
      manifest: {
        name: 'Cube',
        short_name: 'Cube',
        description:
          "A beautiful, instantly responsive 3D Rubik's Cube you can scramble, solve, and time.",
        start_url: '/',
        display: 'standalone',
        background_color: '#05070d',
        theme_color: '#05070d',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          // Same artwork also declared maskable: its content already sits
          // within a ~16% margin on every side, comfortably inside the
          // ~80%-safe-zone maskable icons are cropped against.
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,ico}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    // `e2e/**` holds Playwright specs (`*.spec.ts`), which otherwise match
    // Vitest's own default test-file glob and would be picked up (and
    // fail to run) as if they were Vitest tests.
    exclude: [...configDefaults.exclude, 'e2e/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // ARCHITECTURE.md §10's 80%-lines floor targets non-component logic.
      // Excluded here: test files; type-only files with no executable
      // lines (theme/types.ts); the React bootstrap entrypoint (main.tsx);
      // and two files that need a real WebGL/Canvas context (and, for the
      // gesture hook, real requestAnimationFrame + pointer-event delivery
      // — confirmed absent in this project's Browser-pane environment,
      // Foundation Completion Pass, docs/DECISIONS.md) that jsdom doesn't
      // provide — CubeScene.tsx (Canvas/lighting/OrbitControls
      // composition) and useStickerDragGesture.ts (needs a real
      // `useThree()` camera + raycaster to track a drag on a rotation
      // plane) — both verified as far as this environment allows (dev
      // -server console/state checks) rather than end-to-end (see
      // docs/TASKS.md). The pure geometry/decision logic these call into
      // (resolveSwipe.ts, dragTurn.ts, turnHandoff.ts) is fully unit
      // -tested independently, including a numeric cross-check against
      // cubeGeometry.ts's own rotateAboutAxis as ground truth.
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/theme/types.ts',
        'src/main.tsx',
        'src/scene/CubeScene.tsx',
        'src/scene/useStickerDragGesture.ts',
      ],
      thresholds: {
        lines: 80,
        branches: 80,
      },
    },
  },
});

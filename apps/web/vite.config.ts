import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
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
      // and two files that need a real WebGL/Canvas context jsdom doesn't
      // provide — CubeScene.tsx (Canvas/lighting/OrbitControls
      // composition) and useStickerSwipeGesture.ts (needs a real
      // `useThree()` camera to project screen-space swipe directions) —
      // both verified manually via the dev server instead (see
      // docs/TASKS.md). The actual swipe-resolution math these call into
      // (resolveSwipe.ts) is pure and fully unit-tested independently.
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/theme/types.ts',
        'src/main.tsx',
        'src/scene/CubeScene.tsx',
        'src/scene/useStickerSwipeGesture.ts',
      ],
      thresholds: {
        lines: 80,
        branches: 80,
      },
    },
  },
});

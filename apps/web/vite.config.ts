import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // ARCHITECTURE.md §10's 80%-lines floor targets non-component logic.
      // Excluded here: test files; type-only files with no executable
      // lines (theme/types.ts); the React bootstrap entrypoint (main.tsx);
      // and CubeScene.tsx, a thin Canvas/lighting/OrbitControls composition
      // that needs a real WebGL context jsdom doesn't provide (verified
      // manually via the dev server instead — see docs/TASKS.md).
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/theme/types.ts',
        'src/main.tsx',
        'src/scene/CubeScene.tsx',
      ],
      thresholds: {
        lines: 80,
        branches: 80,
      },
    },
  },
});

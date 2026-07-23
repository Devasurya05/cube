import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/caseData.json'],
      thresholds: {
        // ARCHITECTURE.md §10: 90% minimum gate, 95% lines is the
        // long-term target (see docs/DECISIONS.md D-016).
        lines: 90,
        branches: 90,
      },
    },
  },
});

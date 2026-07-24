import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // properties.test.ts runs 5 synchronous 10,000-iteration loops (~35-40s
    // each locally, ROADMAP.md Phase 1 requirement). Vitest 3 enforces
    // testTimeout (default 5000ms) more strictly across the worker boundary
    // than Vitest 2 did for long synchronous (non-async) tests, which never
    // yield to the event loop — raised with headroom for slower CI runners.
    testTimeout: 120_000,
    // Vitest 3's default 'forks' pool has an unfixed bug (vitest-dev/vitest
    // #8164, fixed only in 4.0.0-beta.4+): its birpc worker-progress channel
    // hardcodes a 60s timeout independent of testTimeout, so a test file
    // whose synchronous runtime exceeds ~60s throws a spurious "Timeout
    // calling onTaskUpdate" unhandled error after all tests already passed.
    // The 'threads' pool's RPC channel isn't affected. Scoped to this
    // package only, since only its property suite runs long enough to hit it.
    pool: 'threads',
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

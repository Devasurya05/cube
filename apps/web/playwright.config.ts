import { defineConfig, devices } from '@playwright/test';

const PORT = 5183;

/**
 * ROADMAP.md Phase 3's first E2E smoke suite (ARCHITECTURE.md §1:
 * Playwright). Runs against Vite's dev server directly (not via a nested
 * `pnpm` invocation — see docs/SESSION_HANDOFF.md §4 for why nested pnpm
 * calls fail in this environment's local shim) on a dedicated port so it
 * never collides with a developer's own `pnpm dev` session.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `vite --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});

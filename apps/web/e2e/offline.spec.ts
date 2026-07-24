import { expect, test } from '@playwright/test';
import { formatAlg, invertAlg, parseAlg } from 'cube-engine';
import { DEFAULT_KEY_BINDINGS } from '../src/input/keymap';

/**
 * ROADMAP.md Phase 4: "Full flow works with DevTools set to Offline:
 * scramble -> inspect -> solve -> time recorded -> stats update -> reload
 * page -> data intact." Uses `context.setOffline(true)` (Playwright's
 * equivalent of DevTools' Offline toggle) against real IndexedDB (not
 * fake-indexeddb — this is the one place in the test suite that exercises
 * genuine browser storage end-to-end), proving the whole solve/persist path
 * has zero network dependency, matching ARCHITECTURE.md §6's offline-first
 * requirement.
 *
 * This test runs against `vite dev` (the E2E webServer), whose dev-mode
 * service worker (vite.config.ts's `devOptions.enabled`) exists to prove
 * registration/precache *wiring*, not to fully replicate a production
 * `generateSW` build's offline-reload behavior — `vite dev` serves many
 * individual unbundled module files on demand rather than a finite,
 * precache-able `dist/` set, so a *reload while offline* isn't a faithful
 * signal here regardless of app behavior. That specific property — a
 * repeat visit rendering with no network, off the real production
 * `dist/sw.js` — was verified separately against `vite preview` (see the
 * Phase 4 session log in docs/TASKS.md for the exact method and result);
 * this test instead goes back online before reloading, which still
 * genuinely proves the recorded result persisted to IndexedDB rather than
 * only living in memory.
 */
test('scramble, solve, and record a result while fully offline; data survives a reload', async ({
  page,
  context,
}) => {
  test.setTimeout(45_000);

  await page.goto('/');
  await expect(page.locator('.timer__hint')).toHaveText(/hold space to scramble/i);
  await expect(page.getByRole('combobox', { name: 'Session' })).toBeVisible();

  await context.setOffline(true);

  // Arm, read the real (randomly-seeded) scramble, release to start — all offline.
  await page.keyboard.down(' ');
  const scrambleLocator = page.locator('.timer__scramble');
  await expect(scrambleLocator).toBeVisible();
  const scrambleAlg = (await scrambleLocator.textContent())!.trim();
  await expect(page.locator('.timer__hint')).toHaveText(/release to start/i);
  await page.keyboard.up(' ');
  await expect(page.locator('.timer__hint')).toHaveText(/press space, enter, or escape to stop/i);

  // Solve by applying the scramble's inverse via the default keymap —
  // same deterministic technique as e2e/smoke.spec.ts.
  const solveMoves = invertAlg(parseAlg(scrambleAlg));
  for (const move of solveMoves) {
    const key = DEFAULT_KEY_BINDINGS[formatAlg([move])];
    await page.keyboard.press(key!);
  }
  await page.keyboard.press('Enter');

  // A real solved time was recorded (not DNF) while offline.
  const display = page.locator('.timer__display');
  await expect(display).toHaveText(/^\d/);
  await expect(display).not.toHaveText('DNF');
  const recordedResult = await display.textContent();

  // Stats updated to reflect it, still offline.
  const singleStat = page
    .locator('.session-panel__stats dt', { hasText: /^Single$/ })
    .locator('xpath=following-sibling::dd[1]');
  await expect(singleStat).toHaveText(recordedResult!);

  // Back online to reload (see the class doc comment above for why this
  // test doesn't reload while offline) — data must have actually reached
  // IndexedDB, not just the in-memory store, to still be here.
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Session' })).toBeVisible();
  await expect(
    page
      .locator('.session-panel__stats dt', { hasText: /^Single$/ })
      .locator('xpath=following-sibling::dd[1]'),
  ).toHaveText(recordedResult!);
  await expect(page.locator('.session-panel__history li').first()).toHaveText(recordedResult!);
});

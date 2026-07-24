import { expect, test } from '@playwright/test';
import { formatAlg, invertAlg, parseAlg } from 'cube-engine';
import { DEFAULT_KEY_BINDINGS } from '../src/input/keymap';

/**
 * ROADMAP.md Phase 3 first Playwright smoke suite: load app -> scramble ->
 * apply scripted inverse via simulated keys -> cube reports solved.
 *
 * "Scramble" here is a scripted, known algorithm dispatched via simulated
 * keydown events through the real default keymap (`R U R' U'`, the same
 * published non-solving algorithm cube-engine's own tests use) rather than
 * the UI's own Scramble button — the button's seed is `Date.now()`
 * (non-deterministic), and there is no DOM-exposed way to read back which
 * moves it applied, so a hand-picked algorithm plus its computed inverse
 * gives a fully deterministic test of the exact same keyboard-to-move
 * pipeline a real scramble would exercise.
 */
test('scramble -> keyboard solve via scripted inverse -> cube reports solved', async ({ page }) => {
  await page.goto('/');

  const status = page.getByTestId('cube-status');
  await expect(status).toHaveText(/solved/i); // starts solved

  const scrambleMoves = parseAlg("R U R' U'");
  for (const move of scrambleMoves) {
    const key = DEFAULT_KEY_BINDINGS[formatAlg([move])];
    await page.keyboard.press(key!);
  }
  await expect(status).toBeEmpty();

  const solveMoves = invertAlg(scrambleMoves);
  for (const move of solveMoves) {
    const key = DEFAULT_KEY_BINDINGS[formatAlg([move])];
    await page.keyboard.press(key!);
  }
  await expect(status).toHaveText(/solved/i);
});

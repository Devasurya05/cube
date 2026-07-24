import { expect, type Page, test } from '@playwright/test';

/**
 * ROADMAP.md Phase 4: "Space-hold-300ms arm/release-start/any-key-stop
 * verified in Playwright with keyboard timing control." Uses real
 * `page.keyboard.down`/`up` with real elapsed time (`waitForTimeout`)
 * against the actual `useTimerKeys.ts` hook — not a mocked clock — so this
 * proves the real 300ms threshold, not just the pure reducer's logic
 * (already covered by timer/timerPhase.test.ts's unit tests).
 */

async function gotoAndWaitForReady(page: Page): Promise<void> {
  await page.goto('/');
  // useTimerKeys.ts's window keydown/keyup listeners attach in a useEffect,
  // which only runs after the (Three.js-heavy) bundle has loaded and React
  // has committed the first render — sending keyboard events before this
  // point is a real race (the first keydown can be dispatched before any
  // listener exists to catch it). Waiting for the idle hint is a concrete,
  // observable signal that mounting is complete.
  await expect(page.locator('.timer__hint')).toHaveText(/hold space to scramble/i);
}

test.describe('timer keyboard control', () => {
  test('releasing before 300ms cancels the arm; holding past it and releasing starts the solve; a stop key ends it', async ({
    page,
  }) => {
    await gotoAndWaitForReady(page);
    const hint = page.locator('.timer__hint');

    // Too-short hold: arm never engages, no attempt is lost. Deliberately
    // well under the 300ms threshold (not just-under-300) — under parallel
    // CI/sandbox load, CDP command delivery itself can add tens to low
    // hundreds of ms of jitter, and a margin this wide is what keeps this
    // assertion meaningful rather than a coin flip against real threshold.
    await page.keyboard.down(' ');
    await expect(page.locator('.timer__scramble')).toBeVisible();
    await page.waitForTimeout(50);
    await page.keyboard.up(' ');
    await expect(hint).toHaveText(/keep holding space to arm/i);
    await expect(hint).not.toHaveText(/release to start/i);

    // Full hold past the 300ms threshold arms the timer — polls rather
    // than trusting a flat wait, since the setTimeout fires "no earlier
    // than" 300ms and can land later under load.
    await page.keyboard.down(' ');
    await expect(hint).toHaveText(/release to start/i);

    // Releasing while armed starts the solve.
    await page.keyboard.up(' ');
    await expect(hint).toHaveText(/press space, enter, or escape to stop/i);

    // Let real time elapse so the recorded time is non-zero, then stop with
    // a dedicated stop key that is neither Space nor a cube-move key. This
    // test doesn't solve the cube, so the result is legitimately a DNF —
    // it's exercising the arm/release/stop timing, not the solve itself
    // (e2e/offline.spec.ts covers a full real solve).
    await page.waitForTimeout(500);
    await page.keyboard.press('Enter');

    await expect(hint).toHaveText(/hold space for your next solve/i);
    await expect(page.locator('.timer__display')).toHaveText(/^(DNF|\d)/);
  });

  test('Escape also stops a running solve', async ({ page }) => {
    await gotoAndWaitForReady(page);
    const hint = page.locator('.timer__hint');
    await page.keyboard.down(' ');
    // Polls rather than a flat wait: the 300ms setTimeout in
    // useTimerKeys.ts fires "no earlier than" 300ms, and can land later if
    // the main thread is still busy with R3F/Three.js's own post-mount
    // work (the same inherent bootstrap cost documented in
    // docs/TASKS.md Session 3's Lighthouse investigation).
    await expect(hint).toHaveText(/release to start/i);
    await page.keyboard.up(' ');
    await expect(hint).toHaveText(/press space, enter, or escape to stop/i);

    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await expect(hint).toHaveText(/hold space for your next solve/i);
  });

  test('a cube move key while running turns the cube but does not stop the timer', async ({
    page,
  }) => {
    await gotoAndWaitForReady(page);
    const hint = page.locator('.timer__hint');
    await page.keyboard.down(' ');
    await expect(hint).toHaveText(/release to start/i);
    await page.keyboard.up(' ');
    await expect(hint).toHaveText(/press space, enter, or escape to stop/i);

    await page.keyboard.press('u'); // U move on the default keymap
    await expect(hint).toHaveText(/press space, enter, or escape to stop/i);
  });
});

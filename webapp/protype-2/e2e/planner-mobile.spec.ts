/**
 * planner-mobile.spec.ts — MOB-1 (US-MOB-1-00; grows with stories 01–07)
 *
 * The planner on a phone. Written RED on purpose (story 00): at phone
 * width the planner's header and Jobs column are wider than the screen,
 * and there is no thumb-reachable "+ Add task".
 *
 * WHAT IT CHECKS (story 00 level)
 *   T-MOB-00-1  no sideways page scroll at 375x812 and 390x844
 *   T-MOB-00-2  a phone "+ Add task" button exists  (testid `planner-phone-add-task`,
 *               the hook story 03 adds)
 *   Control: at 1280 the page does not scroll sideways either (desktop is the
 *   baseline MOB-1 must never break).
 *
 * AUTH: same token injection as the other specs (E2E_AUTH_TOKEN via the
 * shared storageState). Skips cleanly when the app lands on /login.
 */
import {test, expect, type Page} from '@playwright/test';

const PHONES = [
  {width: 375, height: 812},
  {width: 390, height: 844},
];

async function openPlanner(page: Page): Promise<boolean> {
  await page.goto('/planner');
  await page.waitForLoadState('networkidle');
  if (page.url().includes('/login')) return false;
  await page.waitForTimeout(1500); // plan list + board settle
  return true;
}

const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

// FOUND in story 00 (2026-12-06): at 375 the page does NOT scroll sideways —
// it CLIPS. The body is `overflow-hidden`, so 14 controls (Add task, Publish
// day, Build Plan, Next day…) sit past the right edge where no one can reach
// them, and a scrollWidth check alone passes. So also list every visible
// control that is not fully on screen.
const controlsOffScreen = (page: Page) =>
  page.evaluate(() => {
    const W = window.innerWidth;
    return [...document.querySelectorAll<HTMLElement>('button, a, input, select, textarea')]
      .filter((e) => e.offsetParent !== null)
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.right > W + 1 || r.left < -1);
      })
      // A control inside a box that scrolls sideways on purpose (a chip row,
      // the week grid) can be scrolled to, so it is not "cut off".
      .filter((e) => {
        for (let p = e.parentElement; p; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX;
          if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth) return false;
        }
        return true;
      })
      .map((e) => (e.innerText || e.title || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 40));
  });

for (const viewport of PHONES) {
  test.describe(`MOB-1 planner @ ${viewport.width}x${viewport.height}`, () => {
    test.use({viewport});

    test('T-MOB-00-1: the page does not scroll sideways', async ({page}) => {
      test.skip(!(await openPlanner(page)), 'Not signed in — set E2E_AUTH_TOKEN (see e2e/global-setup.ts).');
      expect(await sidewaysOverflow(page), 'page is wider than the phone screen').toBeLessThanOrEqual(0);
      expect(await controlsOffScreen(page), 'controls cut off past the screen edge').toEqual([]);
    });

    test('T-MOB-00-2: a thumb-reachable "+ Add task" exists', async ({page}) => {
      test.skip(!(await openPlanner(page)), 'Not signed in — set E2E_AUTH_TOKEN (see e2e/global-setup.ts).');
      await expect(page.getByTestId('planner-phone-add-task')).toBeVisible();
    });
  });
}

test.describe('MOB-1 planner @ 1280x800 (desktop control)', () => {
  test.use({viewport: {width: 1280, height: 800}});
  test('desktop does not scroll sideways, and shows no phone add button', async ({page}) => {
    test.skip(!(await openPlanner(page)), 'Not signed in — set E2E_AUTH_TOKEN (see e2e/global-setup.ts).');
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expect(page.getByTestId('planner-phone-add-task')).toHaveCount(0);
  });
});

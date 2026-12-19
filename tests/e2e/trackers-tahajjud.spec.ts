import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ARTIFACTS_DIR = resolve(process.cwd(), '.playwright-artifacts');
const ROUTES = [
  '/ramadan',
  '/ramadan/rescue',
  '/ramadan/sisters',
  '/journal',
  '/tahajjud',
] as const;

async function assertCleanA11y(page: Page, routePath: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  const summary = severe.map(
    (v) =>
      `${v.impact}: ${v.id} (${v.help}) — ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(
    severe,
    `Axe violations on ${routePath}:\n${summary.join('\n')}`,
  ).toEqual([]);
}

test('desktop & mobile layout, zero overflow, zero errors, Axe audit, and screenshots for trackers + tahajjud', async ({
  page,
}) => {
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(e.message));

  for (const route of ROUTES) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(route, { waitUntil: 'networkidle' });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(desktopOverflow, `Desktop overflow on ${route}`).toBe(true);
    await assertCleanA11y(page, route);

    if (route === '/ramadan' || route === '/journal' || route === '/tahajjud') {
      const name = route.slice(1);
      await page.screenshot({
        path: join(ARTIFACTS_DIR, `${name}-desktop-1280x800.png`),
        fullPage: true,
      });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(route, { waitUntil: 'networkidle' });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(mobileOverflow, `Mobile overflow on ${route}`).toBe(true);

    if (route === '/ramadan' || route === '/journal' || route === '/tahajjud') {
      const name = route.slice(1);
      await page.screenshot({
        path: join(ARTIFACTS_DIR, `${name}-mobile-390x844.png`),
        fullPage: true,
      });
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('localStorage persistence across reload for Prayer, Hifz, Shukr, Tahajjud, Last-Third calc, and JSON import validation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });

  // /ramadan Prayer & Hifz persistence
  await page.goto('/ramadan', { waitUntil: 'networkidle' });
  const fajrBtn = page.getByTestId('salah-toggle-fajr');
  await fajrBtn.click();
  await expect(fajrBtn).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('tab', { name: 'Hifz' }).click();
  await page.getByLabel('Hifz status for Al-Falaq').selectOption('memorizing');

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('salah-toggle-fajr')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('tab', { name: 'Hifz' }).click();
  await expect(page.getByLabel('Hifz status for Al-Falaq')).toHaveValue(
    'memorizing',
  );

  // /journal Shukr persistence + malformed JSON import rejection
  await page.goto('/journal', { waitUntil: 'networkidle' });
  await page.locator('#shukr-input').fill('Alhamdulillah for steady progress');
  await page.getByRole('button', { name: 'Save Shukr Note' }).click();
  await expect(page.getByTestId('shukr-entry').first()).toContainText(
    'Alhamdulillah for steady progress',
  );

  await page.locator('#journal-import-json').fill('{broken json');
  await page.getByRole('button', { name: 'Import Backup JSON' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Invalid JSON',
  );

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('shukr-entry').first()).toContainText(
    'Alhamdulillah for steady progress',
  );

  // /tahajjud Last-Third calc + Night 1 persistence
  await page.goto('/tahajjud', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Mumbai' }).click();
  await expect(page.getByTestId('calc-maghrib')).toHaveText(
    /\d{1,2}:\d{2}\s*(am|pm)/i,
  );
  await expect(page.getByTestId('calc-midnight')).toHaveText(
    /\d{1,2}:\d{2}\s*(am|pm)/i,
  );
  await expect(page.getByTestId('calc-last-third')).toHaveText(
    /\d{1,2}:\d{2}\s*(am|pm)/i,
  );
  await expect(page.getByTestId('calc-fajr')).toHaveText(
    /\d{1,2}:\d{2}\s*(am|pm)/i,
  );

  await page.getByTestId('tahajjud-night-1').click();
  await expect(page.getByTestId('tahajjud-night-1')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('tahajjud-night-1')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

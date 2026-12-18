import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const REPO_ROOT = process.cwd();
const LOCAL_MAIL_DIR = resolve(REPO_ROOT, '.local-mail');
const ARTIFACTS_DIR = resolve(REPO_ROOT, '.playwright-artifacts');
const HEADING_TEXT = 'Turn Every Day Into an Act of Ibadah.';

function loadEnvLocal(): Record<string, string> {
  const envPath = resolve(REPO_ROOT, '.env.local');
  const values: Record<string, string> = {};
  if (!existsSync(envPath)) return values;

  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const httpErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, httpErrors };
}

async function assertNoSeriousA11yViolations(page: Page, routePath: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  const summary = severe.map(
    (v) =>
      `${v.impact ?? 'unknown'}: ${v.id} (${v.help}) — ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(
    severe,
    `Axe critical/serious violations on ${routePath}:\n${summary.join('\n')}`,
  ).toEqual([]);
}

function findNewestLocalMailForEmail(email: string): {
  prefix: string;
  downloadUrl: string;
} | null {
  if (!existsSync(LOCAL_MAIL_DIR)) return null;
  const jsonFiles = readdirSync(LOCAL_MAIL_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();

  for (const file of jsonFiles) {
    const raw = readFileSync(join(LOCAL_MAIL_DIR, file), 'utf8');
    const parsed = JSON.parse(raw) as {
      to?: string;
      downloadUrl?: string;
    };
    if (
      parsed.to?.toLowerCase() === email.toLowerCase() &&
      parsed.downloadUrl
    ) {
      return {
        prefix: file.slice(0, -'.json'.length),
        downloadUrl: parsed.downloadUrl,
      };
    }
  }
  return null;
}

function removeLocalMailByPrefix(prefix: string) {
  for (const ext of ['.json', '.html', '.txt']) {
    const filePath = join(LOCAL_MAIL_DIR, `${prefix}${ext}`);
    if (existsSync(filePath)) {
      rmSync(filePath, { force: true });
    }
  }
}

async function deleteTestLead(email: string) {
  const env = loadEnvLocal();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing local Supabase env vars for E2E test cleanup.');
  }
  const hostname = new URL(url).hostname;
  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)) {
    throw new Error(`Refusing E2E cleanup against non-local host: ${hostname}`);
  }
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase
    .from('leads')
    .delete()
    .eq('email', email.toLowerCase());
  if (error) {
    throw new Error(`Failed to clean up E2E lead: ${error.message}`);
  }
}

test('desktop layout (1280x800), screenshots, zero errors, and no overflow', async ({
  page,
}) => {
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = attachErrorCollectors(page);

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: HEADING_TEXT })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(overflow).toBe(true);

  await page.screenshot({
    path: join(ARTIFACTS_DIR, 'desktop-1280x800.png'),
    fullPage: true,
  });

  expect(errors.consoleErrors).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
  expect(errors.httpErrors).toEqual([]);
});

test('mobile layout (390x844), screenshots, zero errors, and no overflow', async ({
  page,
}) => {
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = attachErrorCollectors(page);

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: HEADING_TEXT })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(overflow).toBe(true);

  await page.screenshot({
    path: join(ARTIFACTS_DIR, 'mobile-390x844.png'),
    fullPage: true,
  });

  expect(errors.consoleErrors).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
  expect(errors.httpErrors).toEqual([]);
});

test('accessibility audit on /, /privacy, and /terms has zero critical or serious violations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const routePath of ['/', '/privacy', '/terms']) {
    const errors = attachErrorCollectors(page);
    await page.goto(routePath, { waitUntil: 'networkidle' });
    await assertNoSeriousA11yViolations(page, routePath);
    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.httpErrors).toEqual([]);
  }
});

test('GoalLogModal updates Salah/Juz gauges and persists across reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.getByRole('button', { name: 'Log worship progress' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.locator('#goal-salah-input').fill('4');
  await page.locator('#goal-juz-input').fill('15');
  await page.getByRole('button', { name: 'Save Progress' }).click();

  await expect(page.getByTestId('salah-percent')).toHaveText('80%');
  await expect(page.getByTestId('quran-percent')).toHaveText('50%');
  await expect(page.getByTestId('donut-juz-count')).toHaveText('15/30');
  await expect(page.getByTestId('donut-percent')).toHaveText('50%');

  await page.reload({ waitUntil: 'networkidle' });

  await expect(page.getByTestId('salah-percent')).toHaveText('80%');
  await expect(page.getByTestId('quran-percent')).toHaveText('50%');
  await expect(page.getByTestId('donut-juz-count')).toHaveText('15/30');
  await expect(page.getByTestId('donut-percent')).toHaveText('50%');
});

test('full local funnel delivers email, serves signed PDF attachment, and cleans up', async ({
  page,
  request,
}) => {
  const testEmail = `e2e-${Date.now()}@example.test`;
  const createdPrefixes: string[] = [];

  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const subscribeForm = page.locator('#subscribe');
    await subscribeForm.locator('#subscribe-email').fill(testEmail);
    await subscribeForm.locator('#subscribe-marketing-consent').check();

    const subResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/subscribe') &&
        res.request().method() === 'POST',
    );
    await subscribeForm
      .getByRole('button', { name: 'Save Link by Email' })
      .click();
    const subResponse = await subResponsePromise;
    expect(subResponse.status()).toBe(200);

    await expect(subscribeForm.getByRole('status')).toBeVisible();

    let mailRecord: { prefix: string; downloadUrl: string } | null = null;
    await expect
      .poll(
        () => {
          mailRecord = findNewestLocalMailForEmail(testEmail);
          return mailRecord !== null;
        },
        { timeout: 5000 },
      )
      .toBe(true);

    expect(mailRecord).not.toBeNull();
    createdPrefixes.push(mailRecord!.prefix);

    const downloadPath = new URL(mailRecord!.downloadUrl).pathname;
    expect(downloadPath).toMatch(/^\/d\/[A-Za-z0-9_-]+$/);

    // GET must not consume token.
    const pageRes = await page.goto(downloadPath, { waitUntil: 'networkidle' });
    expect(pageRes).not.toBeNull();
    expect(pageRes!.headers()['referrer-policy']).toBe('no-referrer');
    expect(pageRes!.headers()['cache-control']).toBe('no-store');
    await expect(
      page.getByRole('heading', { name: 'Confirm Your Download' }),
    ).toBeVisible();

    const downloadApiPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/download') &&
        !res.url().includes('/api/download/file') &&
        res.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Download Planner' }).click();
    const downloadApiRes = await downloadApiPromise;
    expect(downloadApiRes.status()).toBe(200);

    const downloadJson = (await downloadApiRes.json()) as {
      ok: boolean;
      url: string;
      remainingDownloads: number;
    };
    expect(downloadJson.ok).toBe(true);
    expect(downloadJson.remainingDownloads).toBe(4);
    expect(downloadJson.url).toContain('/api/download/file?');

    const fileRes = await request.get(downloadJson.url);
    expect(fileRes.status()).toBe(200);
    expect(fileRes.headers()['content-disposition']).toContain('attachment');
    expect(fileRes.headers()['content-type']).toContain('application/pdf');
    expect(fileRes.headers()['cache-control']).toBe('no-store');
    expect(fileRes.headers()['referrer-policy']).toBe('no-referrer');
    expect(fileRes.headers()['x-content-type-options']).toBe('nosniff');

    const body = await fileRes.body();
    expect(body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  } finally {
    for (const prefix of createdPrefixes) {
      removeLocalMailByPrefix(prefix);
    }
    await deleteTestLead(testEmail);
  }
});

test('/api/download/file rejects tampered signature and path traversal key', async ({
  request,
}) => {
  const futureExp = Math.floor(Date.now() / 1000) + 120;

  const tamperedRes = await request.get(
    `/api/download/file?key=${encodeURIComponent('planners/qirtas-ramadan-daily-planner.pdf')}&exp=${futureExp}&sig=tampered`,
  );
  expect([400, 403]).toContain(tamperedRes.status());
  expect(tamperedRes.headers()['cache-control']).toBe('no-store');
  expect(tamperedRes.headers()['referrer-policy']).toBe('no-referrer');

  const traversalRes = await request.get(
    `/api/download/file?key=${encodeURIComponent('../.env.local')}&exp=${futureExp}&sig=tampered`,
  );
  expect([400, 403]).toContain(traversalRes.status());
  expect(traversalRes.headers()['cache-control']).toBe('no-store');
  expect(traversalRes.headers()['referrer-policy']).toBe('no-referrer');
});

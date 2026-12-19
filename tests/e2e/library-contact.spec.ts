import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const REPO_ROOT = process.cwd();
const ARTIFACTS_DIR = resolve(REPO_ROOT, '.playwright-artifacts');

function loadEnvLocal(): Record<string, string> {
  const envPath = resolve(REPO_ROOT, '.env.local');
  const values: Record<string, string> = {};
  if (!existsSync(envPath)) return values;
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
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

function getLocalAdminSupabase() {
  const env = loadEnvLocal();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing local Supabase env vars.');
  }
  const hostname = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostname)) {
    throw new Error(
      `Refusing E2E operation against non-local host: ${hostname}`,
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function base32ToBuffer(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = input.replace(/=+$/g, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 char: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
): string {
  const key = base32ToBuffer(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

async function assertNoSeriousA11y(page: Page, routePath: string) {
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

async function assertNoOverflow(page: Page, routePath: string) {
  const ok = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(ok, `Horizontal overflow detected on ${routePath}`).toBe(true);
}

test('library hubs desktop layout, Axe audit, and screenshots', async ({
  page,
}) => {
  test.setTimeout(90_000);
  mkdirSync(ARTIFACTS_DIR, { recursive: true });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const axeRoutes = [
    '/library',
    '/duas',
    '/guides/sunnah-fasts',
    '/library/names',
    '/contact',
  ];
  const screenshotRoutes = [
    { path: '/library', name: 'library' },
    { path: '/duas', name: 'duas' },
    { path: '/library/names', name: 'names' },
    { path: '/contact', name: 'contact' },
  ];

  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto('/', { waitUntil: 'networkidle' });
  await assertNoOverflow(page, '/ (desktop)');
  await expect(page.getByText(/Daily Reminder/i)).toBeVisible();

  for (const route of [
    '/library',
    '/duas',
    '/guides/salah',
    '/guides/itikaf',
    '/guides/sunnah-fasts',
    '/library/names',
    '/library/seerah',
    '/library/prophets',
    '/contact',
  ]) {
    await page.goto(route, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, `${route} (desktop)`);
    if (axeRoutes.includes(route)) {
      await assertNoSeriousA11y(page, route);
    }
    const shot = screenshotRoutes.find((s) => s.path === route);
    if (shot) {
      await page.screenshot({
        path: join(ARTIFACTS_DIR, `${shot.name}-desktop-1280x800.png`),
        fullPage: true,
      });
    }
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('duas search/copy, sunnah fasts persistence, prophets switch, and mobile screenshots', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const screenshotRoutes = [
    { path: '/library', name: 'library' },
    { path: '/duas', name: 'duas' },
    { path: '/library/names', name: 'names' },
    { path: '/contact', name: 'contact' },
  ];

  // /duas filter + search + copy button
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/duas', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Travel' }).click();
  await expect(page.locator('[data-testid^="dua-card-"]')).toHaveCount(2);
  await page.getByRole('button', { name: /All \(/ }).click();
  await page.locator('#duas-search').fill('iftar');
  await expect
    .poll(async () => page.locator('[data-testid^="dua-card-"]').count())
    .toBeGreaterThanOrEqual(1);
  const firstCopyBtn = page.getByRole('button', { name: 'Copy' }).first();
  await firstCopyBtn.click();
  await expect(page.getByRole('button', { name: 'Copied ✓' })).toBeVisible();

  // /guides/sunnah-fasts toggle persistence across reload
  await page.goto('/guides/sunnah-fasts', { waitUntil: 'networkidle' });
  const shawwalBtn = page.getByTestId('shawwal-fast-1');
  await expect(shawwalBtn).toHaveAttribute('aria-pressed', 'false');
  await shawwalBtn.click();
  await expect(shawwalBtn).toHaveAttribute('aria-pressed', 'true');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('shawwal-fast-1')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // /library/prophets interactive reader switch
  await page.goto('/library/prophets', { waitUntil: 'networkidle' });
  const secondOption = page.getByRole('option').nth(1);
  await secondOption.click();
  await expect(secondOption).toHaveAttribute('aria-selected', 'true');

  // Mobile pass
  await page.setViewportSize({ width: 390, height: 844 });
  for (const shot of screenshotRoutes) {
    await page.goto(shot.path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(200);
    await assertNoOverflow(page, `${shot.path} (mobile)`);
    await page.screenshot({
      path: join(ARTIFACTS_DIR, `${shot.name}-mobile-390x844.png`),
      fullPage: true,
    });
  }
  for (const route of [
    '/guides/salah',
    '/guides/itikaf',
    '/guides/sunnah-fasts',
    '/library/seerah',
    '/library/prophets',
  ]) {
    await page.goto(route, { waitUntil: 'networkidle' });
    await assertNoOverflow(page, `${route} (mobile)`);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('/contact submits feedback privately and admin aal2 inbox marks it read', async ({
  page,
}) => {
  const supabase = getLocalAdminSupabase();
  const runTag = randomBytes(4).toString('hex');
  const adminEmail = `e2e-fb-admin-${runTag}@example.test`;
  const adminPassword = `Tmp-${randomBytes(12).toString('hex')}!`;
  const feedbackMarker = `E2E private feedback ${runTag}`;
  const senderName = `E2E Sender ${runTag}`;

  let adminUserId = '';

  try {
    // 1. Submit feedback via public /contact form
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/contact', { waitUntil: 'networkidle' });
    await page.locator('#contact-name').fill(senderName);
    await page.locator('#contact-topic').selectOption('content_correction');
    await page.locator('#contact-message').fill(feedbackMarker);
    await page.getByRole('button', { name: 'Send Message' }).click();
    await expect(page.getByRole('status')).toContainText(
      'Shukriya! Aapka message receive ho gaya hai.',
    );

    // Confirm feedback is never exposed publicly on /contact reload
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('body')).not.toContainText(feedbackMarker);

    // 2. Seed disposable admin user, log in with TOTP MFA to aal2
    const { data: createdUser, error: uErr } =
      await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
      });
    if (uErr || !createdUser.user) {
      throw uErr ?? new Error('admin user create failed');
    }
    adminUserId = createdUser.user.id;

    const { error: adminRowErr } = await supabase
      .from('admin_users')
      .insert({ user_id: adminUserId, role: 'admin' });
    if (adminRowErr) throw adminRowErr;

    await page.goto('/admin/login', { waitUntil: 'networkidle' });
    await page.locator('#admin-email').fill(adminEmail);
    await page.locator('#admin-password').fill(adminPassword);
    await page.getByRole('button', { name: 'Continue' }).click();

    const secretEl = page.getByTestId('totp-secret');
    await expect(secretEl).toBeVisible({ timeout: 10_000 });
    const totpSecret = (await secretEl.textContent())?.trim() ?? '';
    await page.locator('#admin-totp-code').fill(generateTotpCode(totpSecret));
    await page.getByRole('button', { name: 'Verify & Open Admin' }).click();

    await expect(
      page.getByRole('heading', { name: 'Feedback Inbox' }),
    ).toBeVisible({ timeout: 15_000 });

    const feedbackCard = page.locator('article', { hasText: feedbackMarker });
    await expect(feedbackCard).toBeVisible();
    await expect(feedbackCard).toContainText(senderName);
    await feedbackCard.getByRole('button', { name: 'Mark Read' }).click();
    await expect(page.getByRole('status')).toContainText(
      'Feedback marked as read.',
    );

    // Verify row moved to read tab
    await page
      .locator('section', { hasText: 'Feedback Inbox' })
      .getByRole('button', { name: 'read', exact: true })
      .click();
    await expect(
      page.locator('article', { hasText: feedbackMarker }),
    ).toBeVisible();
  } finally {
    await supabase
      .from('feedback_messages')
      .delete()
      .eq('message', feedbackMarker);
    if (adminUserId) {
      await supabase.from('admin_users').delete().eq('user_id', adminUserId);
      await supabase.auth.admin.deleteUser(adminUserId);
    }
  }
});

import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const REPO_ROOT = process.cwd();
const ARTIFACTS_DIR = resolve(REPO_ROOT, '.playwright-artifacts');
const LOCAL_STORAGE_ROOT = resolve(REPO_ROOT, '.local-storage');
const RAMADAN_SLUG = 'qirtas-ramadan-planner-2026-2027';
const TAHAJJUD_SLUG = 'qirtas-tahajjud-planner';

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

test('/posts renders both seeded planners with covers and Written by @Propheticechoes', async ({
  page,
}) => {
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/posts', { waitUntil: 'networkidle' });

  const ramadanCard = page.getByTestId(`post-card-${RAMADAN_SLUG}`);
  const tahajjudCard = page.getByTestId(`post-card-${TAHAJJUD_SLUG}`);
  await expect(ramadanCard).toBeVisible();
  await expect(tahajjudCard).toBeVisible();
  await expect(ramadanCard).toContainText('Written by @Propheticechoes');
  await expect(tahajjudCard).toContainText('Written by @Propheticechoes');

  // Verify cover images loaded cleanly
  for (const card of [ramadanCard, tahajjudCard]) {
    const img = card.locator('img');
    await expect(img).toBeVisible();
    const naturalWidth = await img.evaluate(
      (el) => (el as HTMLImageElement).naturalWidth,
    );
    expect(naturalWidth).toBeGreaterThan(100);
  }

  await page.screenshot({
    path: join(ARTIFACTS_DIR, 'posts-desktop-1280x800.png'),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/posts', { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(mobileOverflow).toBe(true);
  await page.screenshot({
    path: join(ARTIFACTS_DIR, 'posts-mobile-390x844.png'),
    fullPage: true,
  });

  expect(consoleErrors).toEqual([]);
});

test('/posts/[slug] renders inline PDF canvas, supports download, like toggle, and pending comment', async ({
  page,
  request,
}) => {
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const supabase = getLocalAdminSupabase();
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const commentMarker = `E2E comment ${Date.now()}`;
  const displayName = 'E2E Tester';

  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/posts/${RAMADAN_SLUG}`, { waitUntil: 'networkidle' });

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(
        async () => canvas.evaluate((el) => (el as HTMLCanvasElement).width),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(200);

    await expect(page.getByTestId('pdf-page-indicator')).toContainText(
      '1 / 51',
    );

    // Click internal PDF hyperlink ("Open Master Navigation Hub ->" on page 1 -> page 2)
    const hubLinkBtn = page.getByRole('button', { name: 'Jump to page 2' });
    await expect(hubLinkBtn).toBeVisible({ timeout: 10_000 });
    await hubLinkBtn.click();
    await expect(page.getByTestId('pdf-page-indicator')).toContainText(
      '2 / 51',
    );
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByTestId('pdf-page-indicator')).toContainText(
      '1 / 51',
    );

    // Download returns real PDF attachment bytes
    const downloadHref = await page
      .getByRole('link', { name: 'Download Free PDF' })
      .first()
      .getAttribute('href');
    expect(downloadHref).toBeTruthy();
    const pdfRes = await request.get(downloadHref!);
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()['content-disposition']).toContain('attachment');
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    await page.screenshot({
      path: join(ARTIFACTS_DIR, 'reader-desktop-1280x800.png'),
      fullPage: true,
    });

    // Like toggle persists across reload, then decrements cleanly back
    const likeBtn = page.getByTestId('reader-like-button');
    const likeCount = page.getByTestId('reader-like-count');
    const initialCount = Number((await likeCount.textContent()) ?? '0');

    await likeBtn.click();
    await expect(likeCount).toHaveText(String(initialCount + 1));
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'true');

    await page.reload({ waitUntil: 'networkidle' });
    await expect(likeCount).toHaveText(String(initialCount + 1));
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'true');

    await likeBtn.click();
    await expect(likeCount).toHaveText(String(initialCount));
    await expect(likeBtn).toHaveAttribute('aria-pressed', 'false');

    // Comment submits as pending and stays hidden publicly
    await page.locator('#comment-name').fill(displayName);
    await page.locator('#comment-body').fill(commentMarker);
    await page.getByRole('button', { name: 'Submit Comment' }).click();
    await expect(page.getByRole('status')).toContainText(
      'Shukriya! Aapka comment review ke baad show hoga.',
    );

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('#comments')).not.toContainText(commentMarker);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('canvas')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(400);
    await expect(
      page.getByText('Unable to render this page inline.'),
    ).toHaveCount(0);
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(mobileOverflow).toBe(true);
    await page.screenshot({
      path: join(ARTIFACTS_DIR, 'reader-mobile-390x844.png'),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
  } finally {
    await supabase.from('post_comments').delete().eq('body', commentMarker);
  }
});

test('admin aal2 MFA login uploads dated PDF, publishes to /posts, approves pending comment, and cleans up', async ({
  page,
}) => {
  const supabase = getLocalAdminSupabase();
  const runTag = randomBytes(4).toString('hex');
  const adminEmail = `e2e-admin-${runTag}@example.test`;
  const adminPassword = `Tmp-${randomBytes(12).toString('hex')}!`;
  const uploadDate = '2026-12-25';
  const uploadTitle = `E2E Dated Planner ${runTag}`;
  const commentText = `E2E approve me ${runTag}`;

  let adminUserId = '';
  let uploadedPostId = '';
  let uploadedStorageKey = '';
  let commentId = '';

  try {
    // Seed disposable admin user + pending comment
    const { data: createdUser, error: uErr } =
      await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
      });
    if (uErr || !createdUser.user)
      throw uErr ?? new Error('user create failed');
    adminUserId = createdUser.user.id;

    const { error: adminRowErr } = await supabase
      .from('admin_users')
      .insert({ user_id: adminUserId, role: 'admin' });
    if (adminRowErr) throw adminRowErr;

    const { data: ramadanPost } = await supabase
      .from('planner_posts')
      .select('id')
      .eq('slug', RAMADAN_SLUG)
      .single();
    if (!ramadanPost) throw new Error('Seeded Ramadan post missing');

    const { data: cRow, error: cErr } = await supabase
      .from('post_comments')
      .insert({
        post_id: ramadanPost.id,
        display_name: 'E2E Reviewer',
        body: commentText,
        visitor_hash: '0'.repeat(64),
        status: 'pending',
      })
      .select('id')
      .single();
    if (cErr || !cRow) throw cErr ?? new Error('comment seed failed');
    commentId = cRow.id;

    // Login -> Enroll TOTP -> Verify to aal2
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/admin/login', { waitUntil: 'networkidle' });
    await page.locator('#admin-email').fill(adminEmail);
    await page.locator('#admin-password').fill(adminPassword);
    await page.getByRole('button', { name: 'Continue' }).click();

    const secretEl = page.getByTestId('totp-secret');
    await expect(secretEl).toBeVisible({ timeout: 10_000 });
    const totpSecret = (await secretEl.textContent())?.trim() ?? '';
    expect(totpSecret.length).toBeGreaterThanOrEqual(16);

    const code = generateTotpCode(totpSecret);
    await page.locator('#admin-totp-code').fill(code);
    await page.getByRole('button', { name: 'Verify & Open Admin' }).click();

    await expect(
      page.getByRole('heading', { name: 'Planner Uploads & Moderation' }),
    ).toBeVisible({ timeout: 15_000 });

    // Upload dated PDF
    const fakePdf = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] >> endobj\n%%EOF',
      'ascii',
    );
    await page.locator('#post-title').fill(uploadTitle);
    await page.locator('#post-date').fill(uploadDate);
    await page.locator('#post-category').selectOption('daily_pdf');
    await page.locator('#post-pdf-file').setInputFiles({
      name: `e2e-${runTag}.pdf`,
      mimeType: 'application/pdf',
      buffer: fakePdf,
    });
    await page.getByRole('button', { name: 'Upload PDF' }).click();
    await expect(page.getByRole('status')).toContainText(
      'PDF uploaded and saved successfully.',
    );

    const { data: uploadedRow } = await supabase
      .from('planner_posts')
      .select('id, storage_key')
      .eq('title', uploadTitle)
      .single();
    expect(uploadedRow).not.toBeNull();
    uploadedPostId = uploadedRow!.id;
    uploadedStorageKey = uploadedRow!.storage_key;
    expect(uploadedStorageKey).toMatch(/^posts\/2026\/12\/25\/.+\.pdf$/);
    expect(existsSync(resolve(LOCAL_STORAGE_ROOT, uploadedStorageKey))).toBe(
      true,
    );

    // Approve pending comment
    const commentCard = page.locator('article', { hasText: commentText });
    await expect(commentCard).toBeVisible();
    await commentCard.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByRole('status')).toContainText(
      'Comment marked as approved.',
    );

    // Confirm uploaded PDF appears publicly under chosen date
    await page.goto(`/posts?date=${uploadDate}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(uploadTitle)).toBeVisible();

    // Confirm approved comment now shows publicly on reader page
    await page.goto(`/posts/${RAMADAN_SLUG}`, { waitUntil: 'networkidle' });
    await expect(page.locator('#comments')).toContainText(commentText);
  } finally {
    if (commentId) {
      await supabase.rpc('moderate_post_comment', {
        p_comment_id: commentId,
        p_new_status: 'hidden',
        p_admin_id: adminUserId || '00000000-0000-0000-0000-000000000000',
      });
      await supabase.from('post_comments').delete().eq('id', commentId);
    }
    if (uploadedPostId) {
      await supabase.from('planner_posts').delete().eq('id', uploadedPostId);
    }
    if (uploadedStorageKey) {
      const fullPath = resolve(LOCAL_STORAGE_ROOT, uploadedStorageKey);
      if (fullPath.startsWith(LOCAL_STORAGE_ROOT) && existsSync(fullPath)) {
        rmSync(fullPath, { force: true });
      }
    }
    if (adminUserId) {
      await supabase.from('admin_users').delete().eq('user_id', adminUserId);
      await supabase.auth.admin.deleteUser(adminUserId);
    }
  }
});

test('accessibility audit on /, /posts, /posts/[slug], /admin/login + mobile footer scroll clearance', async ({
  page,
}) => {
  mkdirSync(ARTIFACTS_DIR, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });

  for (const routePath of [
    '/',
    '/posts',
    `/posts/${RAMADAN_SLUG}`,
    '/admin/login',
  ]) {
    await page.goto(routePath, { waitUntil: 'networkidle' });
    await assertNoSeriousA11y(page, routePath);
  }

  // Mobile scrolled-to-bottom screenshot for bottom pill nav clearance verification
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  await page.screenshot({
    path: join(ARTIFACTS_DIR, 'home-bottom-mobile-390x844.png'),
    fullPage: false,
  });
});

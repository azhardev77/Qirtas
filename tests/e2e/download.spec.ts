import { expect, test } from '@playwright/test';

test('/d/<invalid-token> sets privacy headers and shows clean non-consuming error state', async ({
  page,
}) => {
  const response = await page.goto('/d/invalid-token-placeholder');
  expect(response).not.toBeNull();
  const headers = response!.headers();
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['cache-control']).toBe('no-store');
  expect(headers['x-robots-tag']).toBe('noindex, nofollow');

  const robotsContent = await page
    .locator('meta[name="robots"]')
    .getAttribute('content');
  expect(robotsContent).toContain('noindex');
  expect(robotsContent).toContain('nofollow');

  await expect(
    page.getByRole('heading', { name: 'Confirm Your Download' }),
  ).toBeVisible();

  const apiResponsePromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/download') && res.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Download Planner' }).click();
  const apiRes = await apiResponsePromise;

  expect(apiRes.status()).toBe(400);
  expect(apiRes.headers()['referrer-policy']).toBe('no-referrer');
  expect(apiRes.headers()['cache-control']).toBe('no-store');

  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'This download link is invalid or could not be found.',
  );
});

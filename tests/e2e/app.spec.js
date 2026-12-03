import { test, expect } from '@playwright/test';

test('loads the Financial Kitty application', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Financial Kitty');

  await expect(
    page.getByRole('heading', {
      name: 'Financial Kitty',
      level: 1,
    }),
  ).toBeVisible();
});

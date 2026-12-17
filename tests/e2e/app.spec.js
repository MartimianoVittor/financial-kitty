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

test('registers a preset expense and a typed income and lists both after reload', async ({
  page,
}) => {
  await page.goto('/');

  const entries = page.getByRole('list', { name: 'Lançamentos cadastrados' });
  await expect(page.getByText('Nenhum lançamento cadastrado.')).toBeVisible();
  await page.getByRole('button', { name: 'Conta de luz', exact: true }).click();
  await expect(page.getByLabel('Descrição', { exact: true })).toHaveValue('Conta de luz');
  await page.getByLabel('Valor (R$)').fill('150,00');
  await page.getByLabel('Competência').fill('2026-12-17');
  await page.getByText('Detalhes do vencimento', { exact: true }).click();
  await page.getByLabel('Vencimento', { exact: true }).fill('2026-12-20');
  await page.getByLabel('Fuso do vencimento').fill('Europe/Lisbon');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  const expense = entries.getByRole('listitem').filter({ hasText: 'Conta de luz' });
  await expect(expense).toContainText('150,00');
  await expect(expense).toContainText('20/12/2026');
  await expect(expense).toContainText('Europe/Lisbon');

  await page.getByLabel('Tipo').selectOption('income');
  await expect(page.getByRole('button', { name: 'Salário', exact: true })).toBeVisible();
  await page.getByLabel('Descrição', { exact: true }).fill('Aula particular de quinta-feira');
  await page.getByLabel('Valor (R$)').fill('75,50');
  await page.getByLabel('Competência').fill('2026-12-18');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  await expect(entries.getByRole('listitem')).toHaveCount(2);
  await page.reload();

  const rows = entries.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Aula particular de quinta-feira');
  await expect(rows.nth(0)).toContainText('75,50');
  await expect(rows.nth(1)).toContainText('Conta de luz');
  await expect(rows.nth(1)).toContainText('Europe/Lisbon');
  const hasHorizontalOverflow = await page
    .locator('html')
    .evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test('keeps the form and rejects a value with excess decimal places', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText('Nenhum lançamento cadastrado.')).toBeVisible();
  await page.getByLabel('Descrição', { exact: true }).fill('Compra fictícia');
  await page.getByLabel('Valor (R$)').fill('1,005');
  await page.getByLabel('Competência').fill('2026-12-17');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Informe um valor em reais com até duas casas decimais.',
  );
  await expect(page.getByLabel('Descrição', { exact: true })).toHaveValue('Compra fictícia');
  await expect(page.getByLabel('Valor (R$)')).toHaveValue('1,005');
  await expect(page.getByText('Nenhum lançamento cadastrado.')).toBeVisible();
});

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

test('registers a root category and a child and shows the hierarchy after reload', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Categorias', exact: true }).click();

  const section = page.getByRole('region', { name: 'Categorias', exact: true });
  const name = section.getByLabel('Nome da categoria');
  const compatibility = section.getByLabel('Aceita');
  const parent = section.getByLabel('Categoria superior');
  const save = section.getByRole('button', { name: 'Salvar categoria' });
  const list = section.getByRole('list', { name: 'Categorias cadastradas' });

  await expect(section.getByText('Nenhuma categoria cadastrada.')).toBeVisible();
  await name.fill('Moradia');
  await compatibility.selectOption('expense');
  await save.click();
  await expect(list.getByText('Moradia', { exact: true })).toBeVisible();

  await name.fill('Energia');
  await compatibility.selectOption('expense');
  await parent.selectOption({ label: 'Moradia' });
  await save.click();

  const branch = list
    .getByRole('listitem')
    .filter({ has: page.getByText('Moradia', { exact: true }) });
  await expect(branch.getByRole('listitem').getByText('Energia', { exact: true })).toBeVisible();

  await page.reload();
  await expect(branch.getByRole('listitem').getByText('Energia', { exact: true })).toBeVisible();
  await expect(parent.locator('option').filter({ hasText: 'Moradia / Energia' })).toHaveCount(1);
  await expect(page.getByText('Nenhum lançamento cadastrado.')).toBeVisible();
  const hasHorizontalOverflow = await page
    .locator('html')
    .evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test('keeps category input when a duplicate or incompatible category is rejected', async ({
  page,
}) => {
  await page.goto('/');

  const section = page.getByRole('region', { name: 'Categorias', exact: true });
  const name = section.getByLabel('Nome da categoria');
  const compatibility = section.getByLabel('Aceita');
  const parent = section.getByLabel('Categoria superior');
  const save = section.getByRole('button', { name: 'Salvar categoria' });
  const list = section.getByRole('list', { name: 'Categorias cadastradas' });

  await name.fill('Saúde');
  await compatibility.selectOption('expense');
  await save.click();
  await expect(list.getByText('Saúde', { exact: true })).toBeVisible();

  await name.fill('  SAU\u0301DE  ');
  await compatibility.selectOption('both');
  await save.click();
  await expect(
    section.getByText('Já existe uma categoria com esse nome neste nível.'),
  ).toBeVisible();
  await expect(name).toHaveValue('  SAU\u0301DE  ');
  await expect(compatibility).toHaveValue('both');

  await name.fill('Consultas');
  await compatibility.selectOption('income');
  await parent.selectOption({ label: 'Saúde' });
  await save.click();
  await expect(section.getByText('Escolha um tipo aceito pela categoria superior.')).toBeVisible();
  await expect(name).toHaveValue('Consultas');
  await expect(compatibility).toHaveValue('income');
  await expect(parent.locator('option:checked')).toHaveText('Saúde');
  await expect(list.getByRole('listitem')).toHaveCount(1);
});

test('classifies transactions with an optional category compatible with their type', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository();
    try {
      await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174071',
        name: 'Despesas antigas',
        compatibility: 'expense',
        isActive: false,
      });
      await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174072',
        name: 'Manutenção antiga',
        parentId: '123e4567-e89b-42d3-a456-426614174071',
        compatibility: 'expense',
      });
    } finally {
      repository.close();
    }
  });
  await page.reload();

  const categorySelect = page.getByLabel('Categoria principal', { exact: true });
  const expenseOption = categorySelect.locator('option').filter({ hasText: 'Moradia' });
  const incomeOption = categorySelect.locator('option').filter({ hasText: 'Trabalho' });
  await expect(categorySelect).toHaveValue('');

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  await expect(categories.getByText('Manutenção antiga', { exact: true })).toBeVisible();
  await expect(
    categorySelect.locator('option').filter({ hasText: 'Despesas antigas' }),
  ).toHaveCount(0);
  const name = categories.getByLabel('Nome da categoria');
  const compatibility = categories.getByLabel('Aceita');
  const saveCategory = categories.getByRole('button', { name: 'Salvar categoria' });

  await name.fill('Moradia');
  await compatibility.selectOption('expense');
  await saveCategory.click();
  await expect(expenseOption).toHaveCount(1);

  await name.fill('Trabalho');
  await compatibility.selectOption('income');
  await saveCategory.click();
  await expect(
    categories.getByRole('list', { name: 'Categorias cadastradas' }).getByText('Trabalho'),
  ).toBeVisible();

  const type = page.getByLabel('Tipo', { exact: true });
  await categorySelect.selectOption({ label: 'Moradia' });
  await expect(incomeOption).toHaveCount(0);
  await type.selectOption('income');
  await expect(categorySelect).toHaveValue('');
  await expect(expenseOption).toHaveCount(0);
  await expect(incomeOption).toHaveCount(1);

  await type.selectOption('expense');
  await categorySelect.selectOption({ label: 'Moradia' });
  await page.getByLabel('Descrição', { exact: true }).fill('Conta de luz de dezembro');
  await page.getByLabel('Valor (R$)').fill('150,00');
  await page.getByLabel('Competência').fill('2026-12-17');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  const entry = page
    .getByRole('list', { name: 'Lançamentos cadastrados' })
    .getByRole('listitem')
    .filter({ hasText: 'Conta de luz de dezembro' });
  await expect(entry).toContainText('Moradia');
  await page.reload();
  await expect(entry).toContainText('Moradia');
});

test('updates the transaction picker and preserves history when a category is deactivated', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository();
    try {
      const parent = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174095',
        name: 'Moradia',
        compatibility: 'expense',
      });
      await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174096',
        name: 'Energia',
        parentId: parent.id,
        compatibility: 'expense',
      });
      await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174097',
        name: 'Aluguel',
        parentId: parent.id,
        compatibility: 'expense',
      });
    } finally {
      repository.close();
    }
  });
  await page.reload();

  const categorySelect = page.getByLabel('Categoria principal', { exact: true });
  const option = (name) => categorySelect.locator('option').filter({ hasText: name });
  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const categoryButton = (name) => categories.getByRole('button', { name, exact: true });
  const description = page.getByLabel('Descrição', { exact: true });
  const amount = page.getByLabel('Valor (R$)');
  const competence = page.getByLabel('Competência');

  await expect(option('Moradia / Energia')).toHaveCount(1);
  await categorySelect.selectOption({ label: 'Moradia / Energia' });
  await description.fill('Conta de luz anterior');
  await amount.fill('150,00');
  await competence.fill('2026-12-17');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  const savedEntry = page
    .getByRole('list', { name: 'Lançamentos cadastrados' })
    .getByRole('listitem')
    .filter({ hasText: 'Conta de luz anterior' });
  await expect(savedEntry).toContainText('Moradia / Energia');
  await categoryButton('Desativar Moradia / Aluguel').click();
  await expect(option('Moradia / Aluguel')).toHaveCount(0);

  await categorySelect.selectOption({ label: 'Moradia / Energia' });
  await description.fill('Rascunho em andamento');
  await amount.fill('19,90');
  await competence.fill('2026-12-18');
  await categoryButton('Desativar Moradia').click();
  await expect(categorySelect).toHaveValue('');
  await expect(option('Moradia / Energia')).toHaveCount(0);
  await expect(page.getByText('A categoria selecionada ficou indisponível.')).toBeVisible();
  await expect(description).toHaveValue('Rascunho em andamento');
  await expect(amount).toHaveValue('19,90');
  await expect(competence).toHaveValue('2026-12-18');
  await expect(
    categories.getByText('Despesas · Indisponível pela categoria superior'),
  ).toBeVisible();
  await expect(savedEntry).toContainText('Moradia / Energia');

  await page.reload();
  await expect(categoryButton('Ativar Moradia')).toBeEnabled();
  await expect(option('Moradia / Energia')).toHaveCount(0);
  await categoryButton('Ativar Moradia').click();
  await expect(option('Moradia / Energia')).toHaveCount(1);
  await expect(option('Moradia / Aluguel')).toHaveCount(0);
  await expect(categoryButton('Ativar Moradia / Aluguel')).toBeEnabled();
  await expect(savedEntry).toContainText('Moradia / Energia');
});

test('renames a category and updates the paths of existing transactions', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { registerTransaction } =
      await import('/src/application/transactions/transaction-use-cases.js');
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const categories = await openCategoryRepository();
    const transactions = await openTransactionRepository();
    try {
      const parent = await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174111',
        name: 'Moradia',
        compatibility: 'expense',
      });
      const child = await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174112',
        name: 'Energia',
        parentId: parent.id,
        compatibility: 'expense',
      });
      await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174113',
        name: 'Saúde',
        compatibility: 'expense',
      });
      await registerTransaction(
        {
          type: 'expense',
          description: 'Conta de luz anterior',
          amountMinor: 15000,
          currency: 'BRL',
          competenceDate: '2026-12-17',
          categoryId: child.id,
        },
        transactions,
      );
    } finally {
      transactions.close();
      categories.close();
    }
  });
  await page.reload();

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const rename = categories.getByRole('button', { name: 'Renomear Moradia', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Renomear categoria', exact: true });
  const name = dialog.getByLabel('Novo nome');
  const savedEntry = page
    .getByRole('list', { name: 'Lançamentos cadastrados' })
    .getByRole('listitem')
    .filter({ hasText: 'Conta de luz anterior' });
  const categorySelect = page.getByLabel('Categoria principal', { exact: true });
  await categorySelect.selectOption({ label: 'Moradia / Energia' });
  const selectedCategoryId = await categorySelect.inputValue();
  await expect(savedEntry).toContainText('Moradia / Energia');

  await rename.click();
  await expect(name).toHaveValue('Moradia');
  await name.fill('Nome descartado');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();

  await rename.click();
  await expect(name).toHaveValue('Moradia');
  await name.fill('  SAU\u0301DE  ');
  const save = dialog.getByRole('button', { name: 'Salvar nome' });
  await save.click();
  await expect(
    dialog.getByText('Já existe uma categoria com esse nome neste nível.'),
  ).toBeVisible();
  await expect(name).toHaveValue('  SAU\u0301DE  ');

  await name.fill('Casa');
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(
    categories.getByRole('button', { name: 'Renomear Casa / Energia', exact: true }),
  ).toBeVisible();
  await expect(categorySelect).toHaveValue(selectedCategoryId);
  await expect(categorySelect.locator('option:checked')).toHaveText('Casa / Energia');
  await expect(savedEntry).toContainText('Casa / Energia');

  await page.reload();
  await expect(savedEntry).toContainText('Casa / Energia');
  await expect(
    categories.getByRole('button', { name: 'Renomear Casa', exact: true }),
  ).toBeVisible();
});

test('moves a category between parents and the root while preserving transaction history', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { registerTransaction } =
      await import('/src/application/transactions/transaction-use-cases.js');
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const categories = await openCategoryRepository();
    const transactions = await openTransactionRepository();
    try {
      const root = await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174141',
        name: 'Moradia',
        compatibility: 'expense',
      });
      const child = await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174142',
        name: 'Energia',
        parentId: root.id,
        compatibility: 'expense',
      });
      const leaf = await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174143',
        name: 'Iluminação',
        parentId: child.id,
        compatibility: 'expense',
      });
      await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174144',
        name: 'Serviços antigos',
        compatibility: 'expense',
        isActive: false,
      });
      await categories.insert({
        id: '123e4567-e89b-42d3-a456-426614174145',
        name: 'Rendimentos',
        compatibility: 'income',
      });
      await registerTransaction(
        {
          type: 'expense',
          description: 'Lançamento da iluminação',
          amountMinor: 15000,
          currency: 'BRL',
          competenceDate: '2026-12-17',
          categoryId: leaf.id,
        },
        transactions,
      );
    } finally {
      transactions.close();
      categories.close();
    }
  });
  await page.reload();

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Mover categoria', exact: true });
  const destination = dialog.getByLabel('Mover para', { exact: true });
  const save = dialog.getByRole('button', { name: 'Mover categoria', exact: true });
  const categorySelect = page.getByLabel('Categoria principal', { exact: true });
  const saved = page
    .getByRole('list', { name: 'Lançamentos cadastrados' })
    .getByRole('listitem')
    .filter({ hasText: 'Lançamento da iluminação' });

  await categorySelect.selectOption({ label: 'Moradia / Energia / Iluminação' });
  await expect(saved).toContainText('Moradia / Energia / Iluminação');
  await categories.getByRole('button', { name: 'Mover Moradia / Energia', exact: true }).click();
  await expect(destination.locator('option:checked')).toHaveText('Moradia');
  await expect(destination.locator('option').filter({ hasText: 'Iluminação' })).toHaveCount(0);

  await destination.selectOption({ label: 'Rendimentos' });
  await save.click();
  await expect(
    dialog.getByText('A categoria superior precisa aceitar os tipos da categoria movida.'),
  ).toBeVisible();
  await expect(saved).toContainText('Moradia / Energia / Iluminação');

  await destination.selectOption({ label: 'Serviços antigos' });
  await expect(
    dialog.getByText('A categoria ficará indisponível para novos lançamentos.'),
  ).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(categorySelect).toHaveValue('');
  await expect(categorySelect.locator('option').filter({ hasText: 'Iluminação' })).toHaveCount(0);
  await expect(saved).toContainText('Serviços antigos / Energia / Iluminação');
  await expect(saved).toContainText('150,00');

  await page.reload();
  await expect(saved).toContainText('Serviços antigos / Energia / Iluminação');
  await categories
    .getByRole('button', { name: 'Mover Serviços antigos / Energia', exact: true })
    .click();
  await destination.selectOption('');
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(
    categorySelect.locator('option').filter({ hasText: 'Energia / Iluminação' }),
  ).toHaveCount(1);
  await expect(saved).toContainText('Energia / Iluminação');
  await expect(saved).not.toContainText('Serviços antigos');
});

import { test, expect } from '@playwright/test';

test('previews and optionally applies the basic category template', async ({ page }) => {
  await page.goto('/');

  const section = page.getByRole('region', { name: 'Categorias', exact: true });
  const list = section.getByRole('list', { name: 'Categorias cadastradas' });
  const trigger = section.getByRole('button', { name: 'Ver modelo Básico' });
  const dialog = page.getByRole('dialog', { name: 'Modelo Básico' });
  const preview = dialog.getByRole('list', { name: 'Categorias do modelo' });

  await trigger.click();
  await expect(preview.getByRole('listitem')).toHaveText([
    'Moradia',
    'Alimentação',
    'Transporte',
    'Receitas',
  ]);
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(trigger).toBeFocused();
  await expect(list.getByRole('listitem')).toHaveCount(0);

  await trigger.click();
  await dialog.getByRole('button', { name: 'Aplicar modelo' }).click();
  await expect(dialog).toBeHidden();
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(trigger).toBeHidden();
  await expect(section.getByText('Modelo Básico aplicado.', { exact: true })).toBeVisible();

  const transactionPicker = page.getByLabel('Categoria principal', { exact: true });
  await expect(transactionPicker.getByRole('option', { name: 'Moradia' })).toHaveCount(1);
  await expect(transactionPicker.getByRole('option', { name: 'Receitas' })).toHaveCount(0);
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await expect(trigger).toBeHidden();
  await expect(section.getByRole('button', { name: 'Renomear Moradia' })).toBeEnabled();
});

test('changes or clears one transaction category from the history and refreshes a stale choice', async ({
  page,
}) => {
  await page.goto('/');
  const fixture = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const categories = await openCategoryRepository();
    const transactions = await openTransactionRepository();
    const addCategory = (name, compatibility, parentId = null) =>
      categories.insert({ id: globalThis.crypto.randomUUID(), name, compatibility, parentId });

    try {
      const home = await addCategory('Casa', 'expense');
      const power = await addCategory('Energia', 'expense', home.id);
      await addCategory('Receitas', 'income');
      const archived = await addCategory('Papelaria', 'expense');
      await categories.trash(archived.id);
      await transactions.insert({
        id: globalThis.crypto.randomUUID(),
        type: 'expense',
        description: 'Conta fictícia',
        competenceDate: '2026-12-17',
        originalAmount: { amountMinor: 18000, currency: 'BRL', scale: 2 },
      });
      return { homeId: home.id, powerId: power.id };
    } finally {
      transactions.close();
      categories.close();
    }
  });
  await page.reload();

  const history = page.getByRole('list', { name: 'Lançamentos cadastrados' });
  const entry = history.getByRole('listitem').filter({ hasText: 'Conta fictícia' });
  const action = entry.getByRole('button', { name: 'Alterar categoria de Conta fictícia' });
  const dialog = page.getByRole('dialog', { name: 'Alterar categoria' });
  const category = dialog.getByLabel('Nova categoria');
  const save = dialog.getByRole('button', { name: 'Salvar categoria' });

  await action.click();
  await expect(dialog).toContainText('Categoria atual: Sem categoria');
  await expect(save).toBeDisabled();
  await expect(category.getByRole('option', { name: 'Receitas' })).toHaveCount(0);
  await expect(category.getByRole('option', { name: 'Papelaria' })).toHaveCount(0);
  await category.selectOption({ label: 'Casa / Energia' });
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(action).toBeFocused();
  await expect(entry).not.toContainText('Casa / Energia');

  await action.click();
  await category.selectOption({ label: 'Casa / Energia' });
  await page.evaluate(async (id) => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository();
    try {
      await repository.rename(id, 'Moradia');
    } finally {
      repository.close();
    }
  }, fixture.homeId);
  await save.click();
  await expect(dialog.getByRole('status')).toContainText('Os dados mudaram');
  await expect(save).toBeDisabled();
  await category.selectOption({ label: 'Moradia / Energia' });
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(action).toBeFocused();
  await expect(entry).toContainText('Moradia / Energia');
  await expect(entry).toContainText('180,00');

  await page.evaluate(async (id) => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository();
    try {
      await repository.trash(id);
    } finally {
      repository.close();
    }
  }, fixture.powerId);
  await page.reload();
  await expect(entry).toContainText('Moradia / Energia (na lixeira)');
  await action.click();
  await expect(dialog).toContainText('Categoria atual: Moradia / Energia (na lixeira)');
  await expect(save).toBeDisabled();
  await category.selectOption({ label: 'Sem categoria' });
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(entry).not.toContainText('Moradia / Energia');
  await page.reload();
  await expect(entry).toContainText('180,00');
  await action.click();
  await expect(dialog).toContainText('Categoria atual: Sem categoria');
});

test('previews and merges a leaf, updates history and restores only the category', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const categories = await openCategoryRepository();
    const transactions = await openTransactionRepository();
    const addCategory = (name, parentId = null) =>
      categories.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        parentId,
        compatibility: 'expense',
      });
    const addTransaction = (description, categoryId) =>
      transactions.insert({
        id: globalThis.crypto.randomUUID(),
        type: 'expense',
        description,
        categoryId,
        competenceDate: '2026-12-17',
        originalAmount: { amountMinor: 12500, currency: 'BRL', scale: 2 },
      });
    try {
      const home = await addCategory('Casa');
      const work = await addCategory('Trabalho');
      const source = await addCategory('Internet', home.id);
      const namesake = await addCategory('Internet', work.id);
      await addCategory('Serviços');
      await addTransaction('Internet residencial', source.id);
      await addTransaction('Internet profissional', namesake.id);
    } finally {
      transactions.close();
      categories.close();
    }
  });
  await page.reload();

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const picker = page.getByLabel('Categoria principal', { exact: true });
  const history = page.getByRole('list', { name: 'Lançamentos cadastrados' });
  const source = 'Casa / Internet';
  const destination = 'Serviços';
  const other = 'Trabalho / Internet';
  const entry = history.getByRole('listitem').filter({ hasText: 'Internet residencial' });
  const otherEntry = history.getByRole('listitem').filter({ hasText: 'Internet profissional' });
  const option = picker.locator('option').filter({ hasText: source });
  await expect(option).toHaveCount(1);
  const originalId = await option.getAttribute('value');
  const merge = categories.getByRole('button', { name: `Mesclar ${source}` });
  const restore = categories.getByRole('button', { name: `Restaurar ${source}` });
  const dialog = page.getByRole('dialog', { name: 'Mesclar categorias' });
  const destinationPicker = dialog.getByLabel('Categoria de destino');
  const confirm = dialog.getByRole('button', { name: 'Mesclar e enviar origem à lixeira' });

  await merge.click();
  await expect(confirm).toBeDisabled();
  await destinationPicker.selectOption({ label: destination });
  await expect(dialog.getByRole('list', { name: 'Lançamentos a transferir' })).toContainText(
    'Internet residencial',
  );
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(merge).toBeFocused();
  await expect(entry).toContainText(source);

  await merge.click();
  await destinationPicker.selectOption({ label: destination });
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(restore).toBeFocused();
  await expect(option).toHaveCount(0);
  await expect(entry).toContainText(destination);
  await expect(entry).toContainText('125,00');
  await expect(otherEntry).toContainText(other);

  await page.reload();
  await expect(entry).toContainText(destination);
  await expect(otherEntry).toContainText(other);
  await restore.click();
  await expect(option).toHaveAttribute('value', originalId);
  await expect(entry).toContainText(destination);
});

test('resolves merge conflicts in the dialog and persists the reviewed destinations', async ({
  page,
}) => {
  await page.goto('/');
  const leafId = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const categories = await openCategoryRepository();
    const transactions = await openTransactionRepository();
    const addCategory = (name, parentId = null, compatibility = 'expense') =>
      categories.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        parentId,
        compatibility,
      });
    const addTransaction = (description, categoryId, type = 'expense') =>
      transactions.insert({
        id: globalThis.crypto.randomUUID(),
        type,
        description,
        categoryId,
        competenceDate: '2026-12-17',
        originalAmount: { amountMinor: 18000, currency: 'BRL', scale: 2 },
      });
    try {
      const source = await addCategory('Casa', null, 'both');
      const internet = await addCategory('Internet', source.id);
      const fiber = await addCategory('Fibra', internet.id);
      const archived = await addCategory('Cabo', source.id);
      await addCategory('Recebimentos', source.id, 'income');
      const conflict = await addCategory('Trabalho');
      const namesake = await addCategory('Internet', conflict.id);
      await addCategory('Moradia', null, 'both');
      await addCategory('Reembolsos', null, 'income');
      await addTransaction('Despesa da casa', source.id);
      await addTransaction('Plano de fibra', fiber.id);
      await addTransaction('Reembolso fictício', source.id, 'income');
      await categories.trash(archived.id);
      await categories.trash(namesake.id);
      return fiber.id;
    } finally {
      transactions.close();
      categories.close();
    }
  });
  await page.reload();

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const picker = page.getByLabel('Categoria principal', { exact: true });
  const history = page.getByRole('list', { name: 'Lançamentos cadastrados' });
  const direct = history.getByRole('listitem').filter({ hasText: 'Despesa da casa' });
  const nested = history.getByRole('listitem').filter({ hasText: 'Plano de fibra' });
  const income = history.getByRole('listitem').filter({ hasText: 'Reembolso fictício' });
  const merge = categories.getByRole('button', { name: 'Mesclar Casa', exact: true });
  const restore = categories.getByRole('button', { name: 'Restaurar Casa', exact: true });
  const archived = categories.getByRole('button', { name: 'Restaurar Casa / Cabo', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Mesclar categorias' });
  const destination = dialog.getByLabel('Categoria de destino');
  const confirm = dialog.getByRole('button', { name: 'Mesclar e enviar origem à lixeira' });

  await expect(nested).toContainText('Casa / Internet / Fibra');
  await merge.click();
  await expect(
    destination.getByRole('option', { name: 'Casa / Internet', exact: true }),
  ).toHaveCount(0);
  await destination.selectOption({ label: 'Trabalho' });
  await expect(dialog.getByRole('group', { name: 'Casa / Internet', exact: true })).toContainText(
    'O nome já está reservado no destino escolhido.',
  );
  await expect(confirm).toBeDisabled();

  await dialog.getByLabel('Novo nome de Casa / Internet (opcional)').fill('Internet residencial');
  await dialog.getByLabel('Superior de Casa / Recebimentos').selectOption({ label: 'Moradia' });
  await dialog.getByLabel('Destino das receitas').selectOption({ label: 'Reembolsos' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('button', { name: 'Atualizar prévia' }).click();
  await expect(dialog.getByRole('list', { name: 'Subcategorias que serão movidas' })).toContainText(
    'Casa / Internet para Trabalho / Internet residencial',
  );
  await expect(dialog.getByRole('list', { name: 'Subcategorias que serão movidas' })).toContainText(
    'Casa / Recebimentos para Moradia / Recebimentos',
  );
  await expect(
    dialog.getByRole('list', { name: 'Subcategorias que permanecerão na lixeira' }),
  ).toContainText('Casa / Cabo');
  const transfers = dialog.getByRole('list', { name: 'Lançamentos a transferir' });
  await expect(
    transfers.getByRole('listitem').filter({ hasText: 'Despesa da casa' }),
  ).toContainText('Destino Trabalho');
  await expect(
    transfers.getByRole('listitem').filter({ hasText: 'Reembolso fictício' }),
  ).toContainText('Destino Reembolsos');
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(direct).toContainText('Trabalho');
  await expect(nested).toContainText('Trabalho / Internet residencial / Fibra');
  await expect(income).toContainText('Reembolsos');
  await expect(
    picker.locator('option').filter({ hasText: 'Trabalho / Internet residencial / Fibra' }),
  ).toHaveAttribute('value', leafId);

  await page.reload();
  await expect(nested).toContainText('Trabalho / Internet residencial / Fibra');
  await expect(income).toContainText('Reembolsos');
  await restore.click();
  await expect(restore).toHaveCount(0);
  await expect(archived).toBeEnabled();
  await expect(direct).toContainText('Trabalho');
  await expect(nested).toContainText('Trabalho / Internet residencial / Fibra');
  await expect(income).toContainText('Reembolsos');
});

test('trashes and restores a leaf category without losing linked transactions', async ({
  page,
}) => {
  await page.goto('/');

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const name = categories.getByLabel('Nome da categoria', { exact: true });
  const compatibility = categories.getByLabel('Aceita', { exact: true });
  const parent = categories.getByLabel('Categoria superior');
  const save = categories.getByRole('button', { name: 'Salvar categoria' });
  const picker = page.getByLabel('Categoria principal', { exact: true });
  const leafOption = picker.locator('option').filter({ hasText: 'Moradia / Energia' });
  const deleteButton = categories.getByRole('button', { name: 'Excluir Moradia / Energia' });
  const restoreButton = categories.getByRole('button', { name: 'Restaurar Moradia / Energia' });

  await name.fill('Moradia');
  await compatibility.selectOption('expense');
  await save.click();
  await parent.selectOption({ label: 'Moradia' });
  await name.fill('Energia');
  await compatibility.selectOption('expense');
  await save.click();
  await picker.selectOption({ label: 'Moradia / Energia' });
  const categoryId = await picker.inputValue();
  await page.getByLabel('Descrição', { exact: true }).fill('Conta fictícia');
  await page.getByLabel('Valor (R$)').fill('150,00');
  await page.getByLabel('Competência').fill('2026-12-17');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  const history = page.getByRole('list', { name: 'Lançamentos cadastrados' });
  const entry = history.getByRole('listitem').filter({ hasText: 'Conta fictícia' });
  await expect(entry).toContainText('Moradia / Energia');
  await deleteButton.click();
  const dialog = page.getByRole('dialog', { name: 'Excluir categoria' });
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(deleteButton).toBeFocused();
  await expect(leafOption).toHaveCount(1);

  await deleteButton.click();
  await dialog.getByRole('button', { name: 'Enviar à lixeira' }).click();
  await expect(restoreButton).toBeEnabled();
  await expect(deleteButton).toHaveCount(0);
  await expect(leafOption).toHaveCount(0);
  await expect(parent.locator('option').filter({ hasText: 'Energia' })).toHaveCount(0);
  await expect(entry).toContainText('Moradia / Energia (na lixeira)');

  await page.reload();
  await expect(restoreButton).toBeEnabled();
  await expect(entry).toContainText('Moradia / Energia (na lixeira)');
  await expect(entry).toContainText('150,00');
  await restoreButton.click();
  await expect(deleteButton).toBeEnabled();
  await expect(entry).not.toContainText('na lixeira');
  await page.reload();
  await expect(leafOption).toHaveAttribute('value', categoryId);
  await expect(entry).toContainText('Moradia / Energia');
});

test('trashes a category branch and keeps a namesake in another branch available', async ({
  page,
}) => {
  await page.goto('/');
  const ids = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository();
    const addCategory = (name, parentId = null) =>
      repository.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        parentId,
        compatibility: 'expense',
      });

    try {
      const home = await addCategory('Casa');
      const internet = await addCategory('Internet', home.id);
      const fiber = await addCategory('Fibra', internet.id);
      const work = await addCategory('Trabalho');
      const namesake = await addCategory('Internet', work.id);
      return { fiber: fiber.id, namesake: namesake.id };
    } finally {
      repository.close();
    }
  });
  await page.reload();

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  const picker = page.getByLabel('Categoria principal', { exact: true });
  const option = (id) => picker.locator(`option[value="${id}"]`);
  await picker.selectOption(ids.fiber);
  await page.getByLabel('Descrição', { exact: true }).fill('Plano de fibra fictício');
  await page.getByLabel('Valor (R$)').fill('89,00');
  await page.getByLabel('Competência').fill('2026-12-17');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();

  const entry = page
    .getByRole('list', { name: 'Lançamentos cadastrados' })
    .getByRole('listitem')
    .filter({ hasText: 'Plano de fibra fictício' });
  await expect(entry).toContainText('Casa / Internet / Fibra');
  await categories.getByRole('button', { name: 'Excluir Casa', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir categoria' });
  const preview = dialog.getByRole('list', { name: 'Categorias que vão para a lixeira' });
  await expect(preview.getByRole('listitem')).toHaveText([
    'Casa',
    'Casa / Internet',
    'Casa / Internet / Fibra',
  ]);
  await dialog.getByRole('button', { name: 'Enviar ramo à lixeira' }).click();
  await expect(option(ids.fiber)).toHaveCount(0);
  await expect(option(ids.namesake)).toHaveText('Trabalho / Internet');
  await expect(entry).toContainText('Casa / Internet / Fibra (na lixeira)');

  await page.reload();
  const restore = (path) =>
    categories.getByRole('button', { name: `Restaurar ${path}`, exact: true });
  await restore('Casa / Internet').click();
  await expect(categories.getByText('Restaure a categoria superior primeiro.')).toBeVisible();
  await restore('Casa').click();
  await expect(restore('Casa / Internet')).toBeEnabled();
  await expect(option(ids.fiber)).toHaveCount(0);
  await restore('Casa / Internet').click();
  await restore('Casa / Internet / Fibra').click();
  await expect(option(ids.fiber)).toHaveText('Casa / Internet / Fibra');
  await expect(option(ids.namesake)).toHaveText('Trabalho / Internet');
  await expect(entry).toContainText('89,00');
  await expect(entry).not.toContainText('na lixeira');
});

test('moves children to selected destinations before trashing their parent', async ({ page }) => {
  await page.goto('/');
  const ids = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository();
    const add = (name, parentId = null) =>
      repository.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        parentId,
        compatibility: 'expense',
      });

    try {
      const home = await add('Casa');
      const work = await add('Trabalho');
      const internet = await add('Internet', home.id);
      const fiber = await add('Fibra', internet.id);
      const power = await add('Energia', home.id);
      const water = await add('Água', home.id);
      await repository.trash(water.id);
      return { work: work.id, fiber: fiber.id, power: power.id };
    } finally {
      repository.close();
    }
  });
  await page.reload();

  const picker = page.getByLabel('Categoria principal', { exact: true });
  const option = (id) => picker.locator(`option[value="${id}"]`);
  await picker.selectOption(ids.fiber);
  await page.getByLabel('Descrição', { exact: true }).fill('Fibra fictícia');
  await page.getByLabel('Valor (R$)').fill('89,00');
  await page.getByLabel('Competência').fill('2026-12-17');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();
  const entry = page.getByRole('listitem').filter({ hasText: 'Fibra fictícia' });
  await expect(entry).toContainText('Casa / Internet / Fibra');

  const categories = page.getByRole('region', { name: 'Categorias', exact: true });
  await categories.getByRole('button', { name: 'Excluir Casa', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir categoria' });
  await dialog
    .getByLabel('O que fazer com as subcategorias?')
    .selectOption({ label: 'Mover subcategorias' });
  const internet = dialog.getByLabel('Destino de Casa / Internet');
  const power = dialog.getByLabel('Destino de Casa / Energia');
  await expect(internet.locator('option').filter({ hasText: 'Casa' })).toHaveCount(0);
  await expect(dialog.getByLabel('Destino de Casa / Água')).toHaveCount(0);
  await internet.selectOption(ids.work);
  await power.selectOption({ label: 'Sem categoria superior (raiz)' });
  await dialog.getByRole('button', { name: 'Mover e enviar à lixeira' }).click();

  const restoreParent = categories.getByRole('button', { name: 'Restaurar Casa', exact: true });
  await expect(restoreParent).toBeEnabled();
  await expect(option(ids.fiber)).toHaveText('Trabalho / Internet / Fibra');
  await expect(option(ids.power)).toHaveText('Energia');
  await expect(entry).toContainText('Trabalho / Internet / Fibra');
  await expect(entry).toContainText('89,00');
  await page.reload();
  await expect(entry).toContainText('Trabalho / Internet / Fibra');
  await restoreParent.click();
  await expect(categories.getByRole('button', { name: 'Restaurar Casa / Água' })).toBeEnabled();
  await expect(option(ids.fiber)).toHaveText('Trabalho / Internet / Fibra');
  await expect(option(ids.power)).toHaveText('Energia');
});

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

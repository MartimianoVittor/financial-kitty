import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('reclassifies one stored record and rejects a competing link or a changed category path', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const { registerTransaction, previewTransactionReclassification, reclassifyTransaction } =
      await import('/src/application/transactions/transaction-use-cases.js');
    const databaseName = 'transactions-reclassification-test';
    const categories = await openCategoryRepository(databaseName);
    const first = await openTransactionRepository(databaseName);
    const second = await openTransactionRepository(databaseName);
    const addCategory = (name, parentId = null) =>
      categories.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        compatibility: 'expense',
        parentId,
      });
    const attempt = (plan, repository) =>
      reclassifyTransaction(plan, repository).then(
        () => null,
        (error) => error.message,
      );

    try {
      const home = await addCategory('Casa');
      const power = await addCategory('Energia', home.id);
      const work = await addCategory('Trabalho');
      const expense = await registerTransaction(
        {
          type: 'expense',
          description: 'Conta fictícia',
          amountMinor: 15000,
          currency: 'BRL',
          competenceDate: '2026-12-17',
          dueDate: '2026-12-22',
          dueTimeZone: 'Europe/Lisbon',
        },
        first,
      );
      const planFor = async (repository, categoryId) => {
        const preview = await previewTransactionReclassification(expense.id, repository);
        return preview.destinations.find((item) => item.categoryId === categoryId);
      };
      const originalPlan = await planFor(first, power.id);
      const competingPlan = await planFor(second, work.id);
      await reclassifyTransaction(competingPlan, second);
      const linkError = await attempt(originalPlan, first);
      const afterLinkConflict = await first.findById(expense.id);
      const stalePath = await planFor(first, power.id);
      await categories.rename(home.id, 'Moradia');
      const pathError = await attempt(stalePath, first);
      const afterPathConflict = await second.findById(expense.id);
      await reclassifyTransaction(await planFor(first, power.id), first);
      const afterFreshPlan = await second.findById(expense.id);
      await categories.trash(power.id);
      await reclassifyTransaction(await planFor(first, null), first);

      return {
        expense,
        work,
        power,
        linkError,
        pathError,
        afterLinkConflict,
        afterPathConflict,
        afterFreshPlan,
        cleared: await second.findById(expense.id),
      };
    } finally {
      first.close();
      second.close();
      categories.close();
    }
  });

  expect(result.linkError).toBe('Transaction reclassification changed since confirmation');
  expect(result.pathError).toBe('Transaction reclassification changed since confirmation');
  expect(result.afterLinkConflict).toEqual({ ...result.expense, categoryId: result.work.id });
  expect(result.afterPathConflict).toEqual(result.afterLinkConflict);
  expect(result.afterFreshPlan).toEqual({ ...result.expense, categoryId: result.power.id });
  expect(result.cleared).toEqual(result.expense);
  expect(result.cleared).not.toHaveProperty('categoryId');
});

test('registers and lists transactions after reopening IndexedDB', async ({ page }) => {
  const databaseName = 'transactions-reopen-test';
  const saved = await page.evaluate(async (name) => {
    const { listTransactions, registerTransaction } =
      await import('/src/application/transactions/transaction-use-cases.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const repository = await openTransactionRepository(name);

    try {
      const emptyList = await listTransactions(repository);
      const missing = await repository.findById('123e4567-e89b-42d3-a456-426614174000');
      const input = {
        type: 'expense',
        description: 'Conta de luz',
        amountMinor: 15000,
        currency: 'BRL',
        competenceDate: '2026-12-17',
        dueDate: '2026-12-20',
        dueTimeZone: 'Europe/Lisbon',
      };
      const transaction = await registerTransaction(input, repository);
      const later = await registerTransaction(
        { ...input, description: 'Conta de água', competenceDate: '2026-12-18' },
        repository,
      );

      return { transaction, later, emptyList, missing };
    } finally {
      repository.close();
    }
  }, databaseName);

  expect(saved.emptyList).toEqual([]);
  expect(saved.missing).toBeNull();

  await page.reload();

  const loaded = await page.evaluate(
    async ({ name, id }) => {
      const { listTransactions } =
        await import('/src/application/transactions/transaction-use-cases.js');
      const { openTransactionRepository } =
        await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
      const repository = await openTransactionRepository(name);

      try {
        const transaction = await repository.findById(id.toUpperCase());

        return {
          transaction,
          all: await listTransactions(repository),
          frozen: Object.isFrozen(transaction) && Object.isFrozen(transaction.originalAmount),
        };
      } finally {
        repository.close();
      }
    },
    { name: databaseName, id: saved.transaction.id },
  );

  expect(loaded.transaction).toEqual(saved.transaction);
  expect(loaded.all).toEqual([saved.later, saved.transaction]);
  expect(loaded.frozen).toBe(true);
});

test('rejects a duplicate ID and preserves the original transaction', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { createLocalTransaction } =
      await import('/src/application/transactions/create-local-transaction.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const repository = await openTransactionRepository('transactions-duplicate-test');

    try {
      const original = createLocalTransaction({
        type: 'expense',
        description: 'Conta de luz',
        amountMinor: 15000,
        currency: 'BRL',
        competenceDate: '2026-12-17',
      });
      await repository.insert(original);

      let errorName;
      try {
        await repository.insert({ ...original, description: 'Conta de água' });
      } catch (error) {
        errorName = error.name;
      }

      return { errorName, original, all: await repository.list() };
    } finally {
      repository.close();
    }
  });

  expect(result.errorName).toBe('ConstraintError');
  expect(result.all).toEqual([result.original]);
});

test('allows only one concurrent insert of the same ID', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { createLocalTransaction } =
      await import('/src/application/transactions/create-local-transaction.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const databaseName = 'transactions-concurrent-test';
    const firstRepository = await openTransactionRepository(databaseName);
    const secondRepository = await openTransactionRepository(databaseName);

    try {
      const first = createLocalTransaction({
        type: 'income',
        description: 'Aula particular',
        amountMinor: 7500,
        currency: 'BRL',
        competenceDate: '2026-12-17',
      });
      const second = { ...first, description: 'Aula em grupo' };
      const outcomes = await Promise.allSettled([
        firstRepository.insert(first),
        secondRepository.insert(second),
      ]);
      const saved = outcomes[0].status === 'fulfilled' ? first : second;

      return {
        outcomes: outcomes.map((outcome) =>
          outcome.status === 'fulfilled' ? 'fulfilled' : outcome.reason.name,
        ),
        saved,
        all: await firstRepository.list(),
      };
    } finally {
      firstRepository.close();
      secondRepository.close();
    }
  });

  expect(result.outcomes.sort()).toEqual(['ConstraintError', 'fulfilled']);
  expect(result.all).toEqual([result.saved]);
});

test('validates the current category hierarchy during transaction insertion', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { registerTransaction } =
      await import('/src/application/transactions/transaction-use-cases.js');
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const databaseName = 'transaction-classification-test';
    const categoryRepository = await openCategoryRepository(databaseName);
    const transactionRepository = await openTransactionRepository(databaseName);

    try {
      const parent = await categoryRepository.insert({
        id: '123e4567-e89b-42d3-a456-426614174061',
        name: 'Moradia',
        compatibility: 'expense',
      });
      const child = await categoryRepository.insert({
        id: '123e4567-e89b-42d3-a456-426614174062',
        parentId: parent.id,
        name: 'Energia',
        compatibility: 'expense',
      });
      const input = {
        type: 'expense',
        description: 'Conta de luz',
        amountMinor: 15000,
        currency: 'BRL',
        competenceDate: '2026-12-17',
        categoryId: child.id,
      };
      const saved = await registerTransaction(input, transactionRepository);
      const invalidCategories = await Promise.allSettled([
        registerTransaction({ ...input, type: 'income' }, transactionRepository),
        registerTransaction(
          { ...input, categoryId: '123e4567-e89b-42d3-a456-426614174063' },
          transactionRepository,
        ),
      ]);

      const otherConnection = await openCategoryRepository(databaseName);
      let unavailable;
      try {
        const deactivation = otherConnection.setActive(parent.id, false);
        const [savedParent, outcome] = await Promise.all([
          deactivation,
          Promise.allSettled([registerTransaction(input, transactionRepository)]),
        ]);
        unavailable = { savedParent, outcome };
      } finally {
        otherConnection.close();
      }

      const failures = [...invalidCategories, ...unavailable.outcome].map((outcome) =>
        outcome.status === 'rejected' ? outcome.reason.name : outcome.status,
      );
      return {
        saved,
        categoryId: child.id,
        failures,
        parentActive: unavailable.savedParent.isActive,
        stored: await transactionRepository.list(),
      };
    } finally {
      transactionRepository.close();
      categoryRepository.close();
    }
  });

  expect(result.failures).toEqual(['RangeError', 'RangeError', 'RangeError']);
  expect(result.parentActive).toBe(false);
  expect(result.saved.categoryId).toBe(result.categoryId);
  expect(result.stored).toEqual([result.saved]);
});

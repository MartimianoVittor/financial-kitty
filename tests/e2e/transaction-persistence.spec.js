import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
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

import { expect, test } from '@playwright/test';

const legacyTransaction = {
  id: '123e4567-e89b-42d3-a456-426614174021',
  type: 'expense',
  description: 'Conta de luz',
  originalAmount: { amountMinor: 15000, currency: 'BRL', scale: 2 },
  competenceDate: '2026-12-17',
  dueDate: '2026-12-20',
  dueTimeZone: 'Europe/Lisbon',
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('applies the basic category template once and rolls back the whole batch on write failure', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { applyBasicCategoryTemplate } =
      await import('/src/application/categories/category-use-cases.js');
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const first = await openCategoryRepository('category-template-atomicity');
    const second = await openCategoryRepository('category-template-atomicity');

    try {
      const store = globalThis.IDBObjectStore.prototype;
      const originalAdd = store.add;
      let firstRecord;
      let writeError;
      try {
        store.add = function (record) {
          firstRecord ??= record;
          return originalAdd.call(this, firstRecord);
        };
        await applyBasicCategoryTemplate(first);
      } catch (error) {
        writeError = error.name;
      } finally {
        store.add = originalAdd;
      }
      const afterFailure = await second.list();
      const results = await Promise.allSettled([
        applyBasicCategoryTemplate(first),
        applyBasicCategoryTemplate(second),
      ]);
      return {
        writeError,
        afterFailure,
        applied: results.filter(({ status }) => status === 'fulfilled').length,
        rejected: results
          .filter(({ status }) => status === 'rejected')
          .map(({ reason }) => reason.message),
        stored: await first.list(),
      };
    } finally {
      first.close();
      second.close();
    }
  });

  expect(result.writeError).toBe('ConstraintError');
  expect(result.afterFailure).toEqual([]);
  expect(result.applied).toBe(1);
  expect(result.rejected).toEqual(['Category store is not empty']);
  expect(result.stored.map(({ name }) => name).sort()).toEqual([
    'Alimentação',
    'Moradia',
    'Receitas',
    'Transporte',
  ]);
});

test('revalidates a merge across connections and rolls back both stores on write failure', async ({
  page,
}) => {
  const result = await page.evaluate(async (example) => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const databaseName = 'category-merge-atomicity';
    const categories = await openCategoryRepository(databaseName);
    const categoryEditor = await openCategoryRepository(databaseName);
    const transactions = await openTransactionRepository(databaseName);
    const addCategory = (name, parentId = null) =>
      categories.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        compatibility: 'expense',
        parentId,
      });
    const snapshot = async () => ({
      categories: await categories.list(),
      transactions: await transactions.list(),
    });
    const attemptMerge = (plan) =>
      categories.merge(plan).then(
        () => null,
        (error) => error.message,
      );

    try {
      const source = await addCategory('Internet');
      const destination = await addCategory('Serviços');
      const child = await addCategory('Cabo', source.id);
      const reserved = await addCategory('Fibra', destination.id);
      await categories.trash(reserved.id);
      await transactions.insert({ ...example, categoryId: source.id });
      await transactions.insert({
        ...example,
        id: globalThis.crypto.randomUUID(),
        categoryId: child.id,
      });
      const beforeInsert = await categories.previewMerge(source.id, destination.id);
      await transactions.insert({
        ...example,
        id: globalThis.crypto.randomUUID(),
        description: 'Lançamento de outra conexão',
        categoryId: source.id,
      });
      const before = await snapshot();
      const staleError = await attemptMerge(beforeInsert);
      const afterStale = await snapshot();

      const beforeRename = await categories.previewMerge(source.id, destination.id);
      await categoryEditor.rename(child.id, 'Fibra');
      const afterRename = await snapshot();
      const hierarchyError = await attemptMerge(beforeRename);
      const afterHierarchyStale = await snapshot();

      const draft = await categories.previewMerge(source.id, destination.id);
      const unresolvedError = await attemptMerge(draft);
      const afterUnresolved = await snapshot();
      const plan = await categories.previewMerge(source.id, destination.id, {
        branches: [{ id: child.id, name: 'Fibra residencial' }],
      });
      const storePrototype = globalThis.IDBObjectStore.prototype;
      const originalPut = storePrototype.put;
      let writeError;
      try {
        storePrototype.put = function (record) {
          if (this.name === 'transactions') {
            return this.add(record);
          }
          return originalPut.call(this, record);
        };
        writeError = await attemptMerge(plan);
      } finally {
        storePrototype.put = originalPut;
      }
      const afterFailure = await snapshot();
      await categories.merge(plan);
      return {
        source,
        destination,
        child,
        before,
        staleError,
        afterStale,
        afterRename,
        hierarchyError,
        afterHierarchyStale,
        unresolvedError,
        afterUnresolved,
        writeError,
        afterFailure,
        merged: await snapshot(),
      };
    } finally {
      transactions.close();
      categoryEditor.close();
      categories.close();
    }
  }, legacyTransaction);

  expect(result.staleError).toBe('Category merge changed since confirmation');
  expect(result.afterStale).toEqual(result.before);
  expect(result.hierarchyError).toBe('Category merge changed since confirmation');
  expect(result.afterHierarchyStale).toEqual(result.afterRename);
  expect(result.unresolvedError).toBe('Category merge has unresolved conflicts');
  expect(result.afterUnresolved).toEqual(result.afterRename);
  expect(result.writeError).toBeTruthy();
  expect(result.afterFailure).toEqual(result.afterRename);
  expect(result.merged.categories).toEqual(
    result.afterRename.categories.map((category) => {
      if (category.id === result.source.id) {
        return { ...category, isDeleted: true };
      }
      if (category.id === result.child.id) {
        return { ...category, parentId: result.destination.id, name: 'Fibra residencial' };
      }
      return category;
    }),
  );
  expect(result.merged.transactions).toEqual(
    result.afterRename.transactions.map((transaction) =>
      transaction.categoryId === result.source.id
        ? { ...transaction, categoryId: result.destination.id }
        : transaction,
    ),
  );
});

test('rejects a stale branch confirmation across IndexedDB connections', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-stale-trash-test';
    const first = await openCategoryRepository(databaseName);
    const second = await openCategoryRepository(databaseName);
    try {
      const parent = await first.insert({
        id: globalThis.crypto.randomUUID(),
        name: 'Casa',
        compatibility: 'expense',
      });
      const child = await first.insert({
        id: globalThis.crypto.randomUUID(),
        name: 'Internet',
        compatibility: 'expense',
        parentId: parent.id,
      });
      await second.insert({
        id: globalThis.crypto.randomUUID(),
        name: 'Energia',
        compatibility: 'expense',
        parentId: parent.id,
      });
      let error;
      try {
        await first.trashBranch(parent.id, [child.id]);
      } catch (failure) {
        error = failure.message;
      }
      const categories = await second.list();
      return {
        error,
        deletedCount: categories.filter((category) => category.isDeleted === true).length,
        names: categories.map((category) => category.name).sort(),
      };
    } finally {
      second.close();
      first.close();
    }
  });
  expect(result).toEqual({
    error: 'Category branch changed since confirmation',
    deletedCount: 0,
    names: ['Casa', 'Energia', 'Internet'],
  });
});

test('keeps the whole hierarchy unchanged if an assisted move conflicts', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-assisted-move-rollback-test';
    const repository = await openCategoryRepository(databaseName);
    const add = (name, parentId = null) =>
      repository.insert({
        id: globalThis.crypto.randomUUID(),
        name,
        parentId,
        compatibility: 'expense',
      });
    let before;
    let message;

    try {
      const home = await add('Casa');
      const work = await add('Trabalho');
      const internet = await add('Internet', home.id);
      const power = await add('Energia', home.id);
      await add('Energia', work.id);
      before = await repository.list();
      try {
        await repository.moveChildrenAndTrash(home.id, [
          { id: internet.id, parentId: null },
          { id: power.id, parentId: work.id },
        ]);
      } catch (error) {
        message = error.message;
      }
    } finally {
      repository.close();
    }

    const reopened = await openCategoryRepository(databaseName);
    try {
      return { message, before, after: await reopened.list() };
    } finally {
      reopened.close();
    }
  });
  expect(result.message).toBe('Category name already exists under the same parent');
  expect(result.after).toEqual(result.before);
});

test('migrates an existing version 1 database and preserves its transactions', async ({ page }) => {
  const result = await page.evaluate(async (transaction) => {
    const databaseName = 'categories-migration-test';
    const legacy = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('transactions', { keyPath: 'id' }).add(transaction);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    legacy.close();

    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const repository = await openTransactionRepository(databaseName);
    try {
      const upgraded = await new Promise((resolve, reject) => {
        const request = globalThis.indexedDB.open(databaseName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return {
          version: upgraded.version,
          stores: Array.from(upgraded.objectStoreNames),
          transactions: await repository.list(),
        };
      } finally {
        upgraded.close();
      }
    } finally {
      repository.close();
    }
  }, legacyTransaction);

  expect(result).toEqual({
    version: 2,
    stores: ['categories', 'transactions'],
    transactions: [legacyTransaction],
  });
});

test('persists a category hierarchy and reopens it with its activation states', async ({
  page,
}) => {
  const databaseName = 'categories-reopen-test';
  const saved = await page.evaluate(async (name) => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const { openTransactionRepository } =
      await import('/src/infrastructure/persistence/indexeddb-transaction-repository.js');
    const repository = await openCategoryRepository(name);
    const transactionRepository = await openTransactionRepository(name);

    try {
      const initialTransactions = await transactionRepository.list();
      const parent = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174023',
        name: 'Moradia',
        compatibility: 'expense',
      });
      const child = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174022',
        name: 'Energia',
        parentId: parent.id,
        compatibility: 'expense',
        isActive: false,
      });
      return { parent, child, initialTransactions };
    } finally {
      transactionRepository.close();
      repository.close();
    }
  }, databaseName);

  expect(saved.initialTransactions).toEqual([]);
  expect(saved.parent.isActive).toBe(true);
  expect(saved.child).toMatchObject({ parentId: saved.parent.id, isActive: false });

  await page.reload();
  const loaded = await page.evaluate(async (name) => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const repository = await openCategoryRepository(name);
    try {
      const categories = await repository.list();
      return { categories, frozen: categories.every(Object.isFrozen) };
    } finally {
      repository.close();
    }
  }, databaseName);

  expect(loaded.categories).toHaveLength(2);
  expect(loaded.categories).toEqual(expect.arrayContaining([saved.parent, saved.child]));
  expect(loaded.frozen).toBe(true);
});

test('allows only one concurrent insert of equivalent category names', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-concurrent-test';
    const first = await openCategoryRepository(databaseName);
    const second = await openCategoryRepository(databaseName);

    try {
      const [one, two] = await Promise.allSettled([
        first.insert({
          id: '123e4567-e89b-42d3-a456-426614174024',
          name: 'Saúde',
          compatibility: 'expense',
        }),
        second.insert({
          id: '123e4567-e89b-42d3-a456-426614174025',
          name: '  SAU\u0301DE  ',
          compatibility: 'both',
        }),
      ]);
      const outcomes = [one, two].map((outcome) =>
        outcome.status === 'fulfilled'
          ? { status: 'fulfilled', category: outcome.value }
          : { status: 'rejected', error: outcome.reason.name, message: outcome.reason.message },
      );

      return { outcomes, stored: await first.list() };
    } finally {
      second.close();
      first.close();
    }
  });

  expect(results.outcomes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ status: 'fulfilled' }),
      {
        status: 'rejected',
        error: 'RangeError',
        message: 'Category name already exists under the same parent',
      },
    ]),
  );
  expect(results.stored).toEqual([
    results.outcomes.find((outcome) => outcome.status === 'fulfilled').category,
  ]);
});

test('registers and lists categories through the application use cases', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { listCategories, registerCategory } =
      await import('/src/application/categories/category-use-cases.js');
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'category-use-cases-test';
    const repository = await openCategoryRepository(databaseName);
    let parent;
    let child;

    try {
      parent = await registerCategory({ name: 'Moradia', compatibility: 'expense' }, repository);
      child = await registerCategory(
        { name: '  Energia  ', parentId: parent.id, compatibility: 'expense', isActive: false },
        repository,
      );
    } finally {
      repository.close();
    }

    const reopened = await openCategoryRepository(databaseName);
    try {
      return { parent, child, categories: await listCategories(reopened) };
    } finally {
      reopened.close();
    }
  });

  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  expect(result.parent.id).toMatch(uuidV4);
  expect(result.child.id).toMatch(uuidV4);
  expect(result.child.id).not.toBe(result.parent.id);
  expect(result.child).toMatchObject({
    name: 'Energia',
    parentId: result.parent.id,
    isActive: false,
  });
  expect(result.categories).toHaveLength(2);
  expect(result.categories).toEqual(expect.arrayContaining([result.parent, result.child]));
});

test('resumes a pending upgrade after the legacy connection closes', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-upgrade-wait-test';
    const legacy = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('transactions', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    try {
      const versionChange = new Promise((resolve) => {
        legacy.onversionchange = (event) => resolve(event.newVersion);
      });
      let opened = false;
      const pending = openCategoryRepository(databaseName).then((repository) => {
        opened = true;
        return repository;
      });

      const version = await versionChange;
      const wasPending = !opened;
      legacy.close();
      const repository = await pending;
      try {
        return { version, wasPending, categories: await repository.list() };
      } finally {
        repository.close();
      }
    } finally {
      legacy.close();
    }
  });

  expect(result).toEqual({ version: 2, wasPending: true, categories: [] });
});

test('persists activation and preserves descendants after reopening IndexedDB', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { isCategoryAvailable } = await import('/src/domain/categories/category.js');
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-activation-test';
    const repository = await openCategoryRepository(databaseName);
    let parent;
    let child;
    let inactiveChild;
    let disabledParent;
    let failures;

    try {
      parent = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174091',
        name: 'Moradia',
        compatibility: 'expense',
      });
      child = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174092',
        name: 'Energia',
        parentId: parent.id,
        compatibility: 'expense',
      });
      inactiveChild = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174093',
        name: 'Aluguel',
        parentId: parent.id,
        compatibility: 'expense',
        isActive: false,
      });
      const invalidChanges = await Promise.allSettled([
        repository.setActive('123e4567-e89b-42d3-a456-426614174094', true),
        repository.setActive(parent.id, 'false'),
      ]);
      failures = invalidChanges.map((outcome) =>
        outcome.status === 'rejected' ? outcome.reason.name : outcome.status,
      );
      disabledParent = await repository.setActive(parent.id.toUpperCase(), false);
    } finally {
      repository.close();
    }

    const reopened = await openCategoryRepository(databaseName);
    try {
      const saved = await reopened.list();
      const unavailable = !isCategoryAvailable(child.id, saved);
      const enabledParent = await reopened.setActive(parent.id, true);
      const reactivated = await reopened.list();
      return {
        saved,
        parent,
        child,
        inactiveChild,
        disabledParent,
        enabledParent,
        failures,
        unavailable,
        restored: isCategoryAvailable(child.id, reactivated),
        stillUnavailable: !isCategoryAvailable(inactiveChild.id, reactivated),
      };
    } finally {
      reopened.close();
    }
  });

  expect(result.failures).toEqual(['RangeError', 'TypeError']);
  expect(result.disabledParent).toEqual({ ...result.parent, isActive: false });
  expect(result.enabledParent).toEqual(result.parent);
  expect(result.saved).toEqual([result.disabledParent, result.child, result.inactiveChild]);
  expect(result).toMatchObject({ unavailable: true, restored: true, stillUnavailable: true });
});

test('persists a renamed category and keeps its identity and hierarchy', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-rename-test';
    const repository = await openCategoryRepository(databaseName);
    let parent;
    let child;
    let sibling;
    let renamed;
    let failures;

    try {
      parent = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174101',
        name: 'Moradia',
        compatibility: 'expense',
        isActive: false,
      });
      child = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174102',
        name: 'Energia',
        parentId: parent.id,
        compatibility: 'expense',
      });
      sibling = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174103',
        name: 'Saúde',
        compatibility: 'expense',
      });
      renamed = await repository.rename(parent.id.toUpperCase(), '  Minha   casa  ');
      const invalidRenames = await Promise.allSettled([
        repository.rename(parent.id, '  SAU\u0301DE  '),
        repository.rename('123e4567-e89b-42d3-a456-426614174104', 'Novo nome'),
      ]);
      failures = invalidRenames.map((outcome) =>
        outcome.status === 'rejected' ? outcome.reason.name : outcome.status,
      );
    } finally {
      repository.close();
    }

    const reopened = await openCategoryRepository(databaseName);
    try {
      return { parent, child, sibling, renamed, failures, categories: await reopened.list() };
    } finally {
      reopened.close();
    }
  });

  expect(result.renamed).toEqual({ ...result.parent, name: 'Minha casa' });
  expect(result.failures).toEqual(['RangeError', 'RangeError']);
  expect(result.categories).toEqual([result.renamed, result.child, result.sibling]);
});

test('allows only one concurrent move when reciprocal parents would create a cycle', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { openCategoryRepository } =
      await import('/src/infrastructure/persistence/indexeddb-category-repository.js');
    const databaseName = 'categories-reciprocal-move-test';
    const repository = await openCategoryRepository(databaseName);
    const otherConnection = await openCategoryRepository(databaseName);
    let first;
    let second;
    let outcomes;

    try {
      first = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174136',
        name: 'Moradia',
        compatibility: 'expense',
      });
      second = await repository.insert({
        id: '123e4567-e89b-42d3-a456-426614174137',
        name: 'Serviços',
        compatibility: 'expense',
      });
      outcomes = await Promise.allSettled([
        repository.move(first.id, second.id),
        otherConnection.move(second.id, first.id),
      ]);
    } finally {
      otherConnection.close();
      repository.close();
    }

    const reopened = await openCategoryRepository(databaseName);
    try {
      const saved = await reopened.list();
      const committed = outcomes.find((outcome) => outcome.status === 'fulfilled');
      const rejected = outcomes.find((outcome) => outcome.status === 'rejected');
      return { first, second, saved, committed: committed?.value, error: rejected?.reason.name };
    } finally {
      reopened.close();
    }
  });

  expect(result.error).toBe('RangeError');
  expect(result.saved.map((category) => category.id)).toEqual([result.first.id, result.second.id]);
  const root = result.saved.find((category) => category.parentId === null);
  const child = result.saved.find((category) => category.parentId !== null);
  expect(child).toEqual({ ...result.committed, parentId: root.id });
});

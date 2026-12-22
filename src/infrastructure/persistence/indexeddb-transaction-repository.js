import { validateCategoryAssignment } from '../../domain/categories/category.js';
import {
  createTransaction,
  normalizeTransactionId,
  previewTransactionReclassification,
  reclassifyTransaction,
} from '../../domain/transactions/transaction.js';
import {
  DATABASE_NAME,
  TRANSACTION_STORE,
  openDatabase,
  runCategoryTransactionRequests,
  runStoreRequest,
  writeWithCategories,
} from './indexeddb-database.js';

export async function openTransactionRepository(databaseName = DATABASE_NAME) {
  const database = await openDatabase(databaseName);

  return {
    async insert(transaction) {
      const record = restoreTransaction(transaction);
      if (record.categoryId === undefined) {
        await runStoreRequest(database, TRANSACTION_STORE, 'readwrite', (store) =>
          store.add(record),
        );
        return;
      }

      await writeWithCategories(database, TRANSACTION_STORE, (store, categories) => {
        validateCategoryAssignment(record.categoryId, record.type, categories);
        store.add(record);
      });
    },

    async findById(id) {
      const key = normalizeTransactionId(id);
      const record = await runStoreRequest(database, TRANSACTION_STORE, 'readonly', (store) =>
        store.get(key),
      );
      return record === undefined ? null : restoreTransaction(record);
    },
    async previewReclassification(id) {
      return runReclassificationRequest(
        database,
        id,
        'readonly',
        previewTransactionReclassification,
      );
    },
    async reclassify(plan) {
      return runReclassificationRequest(
        database,
        plan.transactionId,
        'readwrite',
        (record, categories, store) => {
          const updated = reclassifyTransaction(record, plan, categories);
          store.put(updated);
          return restoreTransaction(updated);
        },
      );
    },

    async list() {
      const records = await runStoreRequest(database, TRANSACTION_STORE, 'readonly', (store) =>
        store.getAll(),
      );
      return records.map(restoreTransaction);
    },

    close() {
      database.close();
    },
  };
}

function runReclassificationRequest(database, id, mode, processRecord) {
  const key = normalizeTransactionId(id);
  return runCategoryTransactionRequests(
    database,
    mode,
    (store) => store.get(key),
    (categories, record, _categoryStore, store) => {
      if (record === undefined) {
        throw new RangeError('Transaction does not exist');
      }
      return processRecord(record, categories, store);
    },
  );
}

function restoreTransaction({ id, originalAmount, ...details }) {
  const { amountMinor, currency, scale } = originalAmount;
  const transaction = createTransaction(id, { ...details, amountMinor, currency });

  if (typeof scale !== 'number') {
    throw new TypeError('Monetary scale must be a number');
  }

  if (scale !== transaction.originalAmount.scale) {
    throw new RangeError(`Invalid scale for currency: ${currency}`);
  }

  return transaction;
}

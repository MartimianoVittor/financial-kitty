import { validateCategoryAssignment } from '../../domain/categories/category.js';
import {
  createTransaction,
  normalizeTransactionId,
} from '../../domain/transactions/transaction.js';
import {
  DATABASE_NAME,
  TRANSACTION_STORE,
  openDatabase,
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

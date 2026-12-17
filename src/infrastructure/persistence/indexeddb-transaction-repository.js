import {
  createTransaction,
  normalizeTransactionId,
} from '../../domain/transactions/transaction.js';

const DATABASE_VERSION = 1;
const TRANSACTION_STORE = 'transactions';

export async function openTransactionRepository(databaseName = 'financial-kitty') {
  const database = await openDatabase(databaseName);

  return {
    async insert(transaction) {
      const record = restoreTransaction(transaction);
      await runRequest(database, 'readwrite', (store) => store.add(record));
    },

    async findById(id) {
      const key = normalizeTransactionId(id);
      const record = await runRequest(database, 'readonly', (store) => store.get(key));
      return record === undefined ? null : restoreTransaction(record);
    },

    async list() {
      const records = await runRequest(database, 'readonly', (store) => store.getAll());
      return records.map(restoreTransaction);
    },

    close() {
      database.close();
    },
  };
}

function openDatabase(databaseName) {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(databaseName, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      request.result.createObjectStore(TRANSACTION_STORE, { keyPath: 'id' });
    };

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

function runRequest(database, mode, issueRequest) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(TRANSACTION_STORE, mode);
    const request = issueRequest(transaction.objectStore(TRANSACTION_STORE));

    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction was aborted'));
    };
  });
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

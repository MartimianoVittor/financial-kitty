export const DATABASE_NAME = 'financial-kitty';
export const TRANSACTION_STORE = 'transactions';
export const CATEGORY_STORE = 'categories';

const DATABASE_VERSION = 2;

export function openDatabase(databaseName) {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(databaseName, DATABASE_VERSION);
    request.onupgradeneeded = ({ oldVersion }) => {
      const database = request.result;
      if (oldVersion < 1) {
        database.createObjectStore(TRANSACTION_STORE, { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        database.createObjectStore(CATEGORY_STORE, { keyPath: 'id' });
      }
    };

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

export function runStoreRequest(database, storeName, mode, issueRequest) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = issueRequest(transaction.objectStore(storeName));

    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction was aborted'));
    };
  });
}

export function writeWithCategories(database, storeName, writeRecord) {
  const stores = storeName === CATEGORY_STORE ? [CATEGORY_STORE] : [CATEGORY_STORE, storeName];

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stores, 'readwrite');
    const categoriesRequest = transaction.objectStore(CATEGORY_STORE).getAll();
    let writtenRecord;
    let writeError;

    categoriesRequest.onsuccess = () => {
      try {
        writtenRecord = writeRecord(transaction.objectStore(storeName), categoriesRequest.result);
      } catch (error) {
        writeError = error;
        transaction.abort();
      }
    };

    transaction.oncomplete = () => resolve(writtenRecord);
    transaction.onabort = () => {
      reject(writeError ?? transaction.error ?? new Error('IndexedDB transaction was aborted'));
    };
  });
}

export function runCategoryMergeRequests(database, mode, processRecords) {
  return runCategoryTransactionRequests(database, mode, (store) => store.getAll(), processRecords);
}

export function runCategoryTransactionRequests(database, mode, readTransactions, processRecords) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([CATEGORY_STORE, TRANSACTION_STORE], mode);
    const categoryStore = transaction.objectStore(CATEGORY_STORE);
    const transactionStore = transaction.objectStore(TRANSACTION_STORE);
    const categories = categoryStore.getAll();
    const transactions = readTransactions(transactionStore);
    let result;
    let processingError;

    // IndexedDB processes the requests in order, so both snapshots are ready here.
    transactions.onsuccess = () => {
      try {
        result = processRecords(
          categories.result,
          transactions.result,
          categoryStore,
          transactionStore,
        );
      } catch (error) {
        processingError = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => {
      reject(
        processingError ?? transaction.error ?? new Error('IndexedDB transaction was aborted'),
      );
    };
  });
}

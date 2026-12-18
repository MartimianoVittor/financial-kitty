import {
  changeCategoryActivation,
  listCategories,
  moveCategory,
  registerCategory,
  renameCategory,
} from './application/categories/category-use-cases.js';
import {
  listTransactions,
  registerTransaction,
} from './application/transactions/transaction-use-cases.js';
import { parseMoney } from './domain/money/money.js';
import { openCategoryRepository } from './infrastructure/persistence/indexeddb-category-repository.js';
import { openTransactionRepository } from './infrastructure/persistence/indexeddb-transaction-repository.js';
import { renderApp } from './presentation/app.js';
import { renderCategories } from './presentation/categories.js';

const root = document.querySelector('#app');

if (!root) {
  throw new Error('Application root element not found.');
}

let transactionRepositoryPromise;
let categoryRepositoryPromise;

function getTransactionRepository() {
  transactionRepositoryPromise ??= openTransactionRepository().catch((error) => {
    transactionRepositoryPromise = undefined;
    throw error;
  });

  return transactionRepositoryPromise;
}

function getCategoryRepository() {
  categoryRepositoryPromise ??= openCategoryRepository().catch((error) => {
    categoryRepositoryPromise = undefined;
    throw error;
  });

  return categoryRepositoryPromise;
}

const updateTransactionCategories = renderApp(root, {
  parseAmount: (decimalText) => parseMoney(decimalText, 'BRL').amountMinor,
  registerTransaction: async (input) =>
    registerTransaction(input, await getTransactionRepository()),
  listTransactions: async () => listTransactions(await getTransactionRepository()),
});

renderCategories(root.querySelector('#categories'), {
  registerCategory: async (input) => registerCategory(input, await getCategoryRepository()),
  listCategories: async () => listCategories(await getCategoryRepository()),
  changeCategoryActivation: async (id, isActive) =>
    changeCategoryActivation(id, isActive, await getCategoryRepository()),
  renameCategory: async (id, name) => renameCategory(id, name, await getCategoryRepository()),
  moveCategory: async (id, parentId) => moveCategory(id, parentId, await getCategoryRepository()),
  onCategoriesLoaded: updateTransactionCategories,
});

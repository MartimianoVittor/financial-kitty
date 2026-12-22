import {
  applyBasicCategoryTemplate,
  changeCategoryActivation,
  listCategories,
  mergeCategories,
  moveCategory,
  moveChildrenAndTrashCategory,
  previewCategoryMerge,
  registerCategory,
  renameCategory,
  restoreCategory,
  trashCategory,
  trashCategoryBranch,
} from './application/categories/category-use-cases.js';
import {
  listTransactions,
  previewTransactionReclassification,
  reclassifyTransaction,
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

const { updateTransactionCategories, refreshTransactions } = renderApp(root, {
  parseAmount: (decimalText) => parseMoney(decimalText, 'BRL').amountMinor,
  registerTransaction: async (input) =>
    registerTransaction(input, await getTransactionRepository()),
  listTransactions: async () => listTransactions(await getTransactionRepository()),
  previewTransactionReclassification: async (id) =>
    previewTransactionReclassification(id, await getTransactionRepository()),
  reclassifyTransaction: async (plan) =>
    reclassifyTransaction(plan, await getTransactionRepository()),
});

renderCategories(root.querySelector('#categories'), {
  applyBasicCategoryTemplate: async () => applyBasicCategoryTemplate(await getCategoryRepository()),
  registerCategory: async (input) => registerCategory(input, await getCategoryRepository()),
  listCategories: async () => listCategories(await getCategoryRepository()),
  changeCategoryActivation: async (id, isActive) =>
    changeCategoryActivation(id, isActive, await getCategoryRepository()),
  renameCategory: async (id, name) => renameCategory(id, name, await getCategoryRepository()),
  moveCategory: async (id, parentId) => moveCategory(id, parentId, await getCategoryRepository()),
  trashCategory: async (id) => trashCategory(id, await getCategoryRepository()),
  trashCategoryBranch: async (id, confirmedDescendantIds) =>
    trashCategoryBranch(id, confirmedDescendantIds, await getCategoryRepository()),
  moveChildrenAndTrashCategory: async (id, destinations) =>
    moveChildrenAndTrashCategory(id, destinations, await getCategoryRepository()),
  previewCategoryMerge: async (sourceId, destinationId, resolutions) =>
    previewCategoryMerge(sourceId, destinationId, await getCategoryRepository(), resolutions),
  mergeCategories: async (plan) => mergeCategories(plan, await getCategoryRepository()),
  restoreCategory: async (id) => restoreCategory(id, await getCategoryRepository()),
  onCategoriesLoaded: updateTransactionCategories,
  onCategoriesMerged: refreshTransactions,
});

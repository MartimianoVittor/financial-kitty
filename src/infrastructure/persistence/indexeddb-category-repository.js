import { mergeCategories, previewCategoryMerge } from '../../domain/categories/category-merge.js';
import { createInitialCategories } from '../../domain/categories/category-template.js';
import {
  createCategory,
  moveCategory,
  moveChildrenAndTrashCategory,
  normalizeCategoryId,
  renameCategory,
  restoreCategory,
  setCategoryActive,
  trashCategory,
  trashCategoryBranch,
} from '../../domain/categories/category.js';
import {
  CATEGORY_STORE,
  DATABASE_NAME,
  openDatabase,
  runCategoryMergeRequests,
  runStoreRequest,
  writeWithCategories,
} from './indexeddb-database.js';

export async function openCategoryRepository(databaseName = DATABASE_NAME) {
  const database = await openDatabase(databaseName);
  return {
    async insert(input) {
      return writeWithCategories(database, CATEGORY_STORE, (store, categories) => {
        const category = createCategory(input, categories);
        store.add(category);
        return category;
      });
    },

    async initialize(inputs) {
      return writeWithCategories(database, CATEGORY_STORE, (store, categories) => {
        const created = createInitialCategories(inputs, categories);
        for (const category of created) {
          store.add(category);
        }
        return created;
      });
    },

    async setActive(id, isActive) {
      return updateCategory(database, id, (category) => setCategoryActive(category, isActive));
    },

    async rename(id, name) {
      return updateCategory(database, id, (category, categories) =>
        renameCategory(category, name, categories),
      );
    },

    async move(id, parentId) {
      return updateCategory(database, id, (category, categories) =>
        moveCategory(category, parentId, categories),
      );
    },

    async trash(id) {
      return updateCategory(database, id, trashCategory);
    },

    async trashBranch(id, confirmedDescendantIds) {
      return updateCategoryBranch(database, id, (category, categories) =>
        trashCategoryBranch(category, categories, confirmedDescendantIds),
      );
    },

    async moveChildrenAndTrash(id, destinations) {
      return updateCategoryBranch(database, id, (category, categories) =>
        moveChildrenAndTrashCategory(category, categories, destinations),
      );
    },

    async previewMerge(sourceId, destinationId, resolutions) {
      return runCategoryMergeRequests(database, 'readonly', (categories, transactions) =>
        previewCategoryMerge(sourceId, destinationId, categories, transactions, resolutions),
      );
    },

    async merge(plan) {
      return runCategoryMergeRequests(
        database,
        'readwrite',
        (categories, transactions, categoryStore, transactionStore) => {
          const updates = mergeCategories(plan, categories, transactions);
          categoryStore.put(updates.source);
          for (const category of updates.movedCategories) {
            categoryStore.put(category);
          }
          for (const record of updates.transactions) {
            transactionStore.put(record);
          }
          return updates.source;
        },
      );
    },

    async restore(id) {
      return updateCategory(database, id, restoreCategory);
    },

    async list() {
      const categories = await runStoreRequest(database, CATEGORY_STORE, 'readonly', (store) =>
        store.getAll(),
      );
      return categories.map((category) => Object.freeze(category));
    },

    close() {
      database.close();
    },
  };
}

function updateCategory(database, id, update) {
  const key = normalizeCategoryId(id);
  return writeWithCategories(database, CATEGORY_STORE, (store, categories) => {
    const category = findCategory(key, categories);
    const updatedCategory = update(category, categories);
    store.put(updatedCategory);
    return updatedCategory;
  });
}

function updateCategoryBranch(database, id, update) {
  const key = normalizeCategoryId(id);
  return writeWithCategories(database, CATEGORY_STORE, (store, categories) => {
    const updates = update(findCategory(key, categories), categories);
    for (const record of updates) {
      store.put(record);
    }
    return updates[0];
  });
}

function findCategory(id, categories) {
  const category = categories.find((candidate) => candidate.id === id);
  if (!category) {
    throw new RangeError('Category does not exist');
  }
  return category;
}

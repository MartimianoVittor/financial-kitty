import {
  createCategory,
  moveCategory,
  normalizeCategoryId,
  renameCategory,
  setCategoryActive,
} from '../../domain/categories/category.js';
import {
  CATEGORY_STORE,
  DATABASE_NAME,
  openDatabase,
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
    const category = categories.find((candidate) => candidate.id === key);
    if (!category) {
      throw new RangeError('Category does not exist');
    }

    const updatedCategory = update(category, categories);
    store.put(updatedCategory);
    return updatedCategory;
  });
}

import {
  createCategory,
  normalizeCategoryId,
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
      const key = normalizeCategoryId(id);
      return writeWithCategories(database, CATEGORY_STORE, (store, categories) => {
        const category = categories.find((candidate) => candidate.id === key);
        if (!category) {
          throw new RangeError('Category does not exist');
        }

        const updatedCategory = setCategoryActive(category, isActive);
        store.put(updatedCategory);
        return updatedCategory;
      });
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

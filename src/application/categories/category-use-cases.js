import { BASIC_CATEGORY_TEMPLATE } from '../../domain/categories/category-template.js';

export async function registerCategory(input, repository) {
  const id = globalThis.crypto.randomUUID();
  return repository.insert({ ...input, id });
}

export async function applyBasicCategoryTemplate(repository) {
  const inputs = BASIC_CATEGORY_TEMPLATE.map((category) => ({
    ...category,
    id: globalThis.crypto.randomUUID(),
  }));
  return repository.initialize(inputs);
}

export async function listCategories(repository) {
  return repository.list();
}

export async function changeCategoryActivation(id, isActive, repository) {
  return repository.setActive(id, isActive);
}

export async function renameCategory(id, name, repository) {
  return repository.rename(id, name);
}

export async function moveCategory(id, parentId, repository) {
  return repository.move(id, parentId);
}

export async function trashCategory(id, repository) {
  return repository.trash(id);
}

export async function trashCategoryBranch(id, confirmedDescendantIds, repository) {
  return repository.trashBranch(id, confirmedDescendantIds);
}

export async function moveChildrenAndTrashCategory(id, destinations, repository) {
  return repository.moveChildrenAndTrash(id, destinations);
}

export async function previewCategoryMerge(sourceId, destinationId, repository, resolutions) {
  return repository.previewMerge(sourceId, destinationId, resolutions);
}

export async function mergeCategories(plan, repository) {
  return repository.merge(plan);
}

export async function restoreCategory(id, repository) {
  return repository.restore(id);
}

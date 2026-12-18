export async function registerCategory(input, repository) {
  const id = globalThis.crypto.randomUUID();
  return repository.insert({ ...input, id });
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

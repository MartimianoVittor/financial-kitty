export async function registerCategory(input, repository) {
  const id = globalThis.crypto.randomUUID();
  return repository.insert({ ...input, id });
}

export async function listCategories(repository) {
  return repository.list();
}

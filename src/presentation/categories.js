const COMPATIBILITY_LABELS = {
  income: 'Receitas',
  expense: 'Despesas',
  both: 'Receitas e despesas',
};

const SAVE_ERROR_MESSAGES = new Map([
  ['Category name must not be blank', 'Informe o nome da categoria.'],
  [
    'Category name already exists under the same parent',
    'Já existe uma categoria com esse nome neste nível.',
  ],
  [
    'Category compatibility exceeds parent compatibility',
    'Escolha um tipo aceito pela categoria superior.',
  ],
  [
    'Parent category does not exist',
    'A categoria superior não está mais disponível para o cadastro.',
  ],
]);

const nameCollator = new Intl.Collator('pt-BR');

export function renderCategories(
  section,
  { registerCategory, listCategories, onCategoriesLoaded },
) {
  const form = section.querySelector('#category-form');
  const fields = section.querySelector('#category-fields');
  const parentSelect = section.querySelector('#category-parent');
  const saveStatus = section.querySelector('#category-save-status');
  const list = section.querySelector('#category-list');
  const listStatus = section.querySelector('#category-list-status');
  const retry = section.querySelector('#category-retry');

  async function refreshCategories() {
    retry.hidden = true;
    listStatus.textContent = 'Carregando categorias…';

    try {
      const categories = await listCategories();
      const hierarchy = updateCategoryViews(categories, list, parentSelect);
      onCategoriesLoaded(hierarchy);
      listStatus.textContent = categories.length === 0 ? 'Nenhuma categoria cadastrada.' : '';
    } catch {
      listStatus.textContent = 'Não foi possível carregar as categorias.';
      retry.hidden = false;
    }
  }

  async function loadCategories() {
    fields.disabled = true;
    await refreshCategories();
    fields.disabled = false;
  }

  retry.addEventListener('click', () => {
    if (!fields.disabled) {
      void loadCategories();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fields.disabled) {
      return;
    }

    const data = new FormData(form);
    fields.disabled = true;
    saveStatus.classList.remove('feedback-error');
    saveStatus.textContent = 'Salvando categoria…';

    try {
      await registerCategory({
        name: data.get('name'),
        compatibility: data.get('compatibility'),
        parentId: data.get('parentId') || null,
      });
      form.reset();
      saveStatus.textContent = 'Categoria salva.';
      await refreshCategories();
    } catch (error) {
      saveStatus.classList.add('feedback-error');
      saveStatus.textContent =
        SAVE_ERROR_MESSAGES.get(error?.message) ??
        'Não foi possível salvar a categoria. Tente novamente.';
    } finally {
      fields.disabled = false;
    }
  });

  void loadCategories();
}

function updateCategoryViews(categories, list, parentSelect) {
  const childrenByParent = new Map();
  const orderedCategories = [...categories].sort((first, second) =>
    nameCollator.compare(first.name, second.name),
  );
  for (const category of orderedCategories) {
    const siblings = childrenByParent.get(category.parentId) ?? [];
    siblings.push(category);
    childrenByParent.set(category.parentId, siblings);
  }

  const entries = document.createDocumentFragment();
  const options = document.createDocumentFragment();
  const hierarchy = [];
  const pending = [];

  function queueChildren(parentId, destination, parentPath, depth) {
    const children = childrenByParent.get(parentId) ?? [];
    for (let index = children.length - 1; index >= 0; index -= 1) {
      pending.push({ category: children[index], destination, parentPath, depth });
    }
  }

  queueChildren(null, entries, '', 0);
  while (pending.length > 0) {
    const { category, destination, parentPath, depth } = pending.pop();
    const path = parentPath ? `${parentPath} / ${category.name}` : category.name;
    const item = renderCategory(category, depth);
    destination.append(item);
    options.append(new Option(path, category.id));
    hierarchy.push({ category, path });

    if (childrenByParent.has(category.id)) {
      const children = document.createElement('ul');
      children.className = 'category-children';
      children.setAttribute('role', 'list');
      item.append(children);
      queueChildren(category.id, children, path, depth + 1);
    }
  }

  const selectedParent = parentSelect.value;
  parentSelect.replaceChildren(parentSelect.options[0], options);
  if (categories.some((category) => category.id === selectedParent)) {
    parentSelect.value = selectedParent;
  }
  list.replaceChildren(entries);
  return hierarchy;
}

function renderCategory(category, depth) {
  const item = document.createElement('li');
  const entry = document.createElement('div');
  const name = document.createElement('strong');
  const details = document.createElement('p');
  const compatibility = COMPATIBILITY_LABELS[category.compatibility];

  entry.className = 'category-entry';
  entry.style.setProperty('--category-depth', depth);
  name.textContent = category.name;
  details.textContent =
    category.isActive === false ? `${compatibility} · Desativada` : compatibility;
  entry.append(name, details);
  item.append(entry);
  return item;
}

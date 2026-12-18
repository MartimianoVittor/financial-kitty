import { isCategoryAvailable } from '../domain/categories/category.js';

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
  { registerCategory, listCategories, changeCategoryActivation, onCategoriesLoaded },
) {
  const form = section.querySelector('#category-form');
  const fields = section.querySelector('#category-fields');
  const parentSelect = section.querySelector('#category-parent');
  const saveStatus = section.querySelector('#category-save-status');
  const list = section.querySelector('#category-list');
  const listStatus = section.querySelector('#category-list-status');
  const actionStatus = section.querySelector('#category-action-status');
  const retry = section.querySelector('#category-retry');

  function setBusy(busy) {
    fields.disabled = busy;
    for (const button of list.querySelectorAll('button[data-category-id]')) {
      button.disabled = busy;
    }
  }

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
    setBusy(true);
    await refreshCategories();
    setBusy(false);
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
    setBusy(true);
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
      setBusy(false);
    }
  });

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-category-id]');
    if (!button || fields.disabled) {
      return;
    }

    const { categoryId, nextActive } = button.dataset;
    setBusy(true);
    actionStatus.classList.remove('feedback-error');
    actionStatus.textContent = 'Atualizando categoria…';

    try {
      const category = await changeCategoryActivation(categoryId, nextActive === 'true');
      actionStatus.textContent = category.isActive ? 'Categoria ativada.' : 'Categoria desativada.';
      await refreshCategories();
    } catch {
      actionStatus.classList.add('feedback-error');
      actionStatus.textContent = 'Não foi possível atualizar a categoria. Tente novamente.';
    } finally {
      setBusy(false);
      if (document.activeElement === document.body || document.activeElement === button) {
        list
          .querySelector(`button[data-category-id="${categoryId}"]`)
          ?.focus({ preventScroll: true });
      }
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
    const item = renderCategory(category, path, depth, categories);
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

function renderCategory(category, path, depth, categories) {
  const item = document.createElement('li');
  const entry = document.createElement('div');
  const content = document.createElement('div');
  const name = document.createElement('strong');
  const details = document.createElement('p');
  const toggle = document.createElement('button');
  const compatibility = COMPATIBILITY_LABELS[category.compatibility];
  const isInactive = category.isActive === false;
  const action = isInactive ? 'Ativar' : 'Desativar';

  entry.className = 'category-entry';
  entry.style.setProperty('--category-depth', depth);
  name.textContent = category.name;
  const facts = [compatibility];
  if (isInactive) {
    facts.push('Desativada');
  } else if (!isCategoryAvailable(category.id, categories)) {
    facts.push('Indisponível pela categoria superior');
  }
  details.textContent = facts.join(' · ');

  toggle.type = 'button';
  toggle.className = 'secondary-button category-activation';
  toggle.textContent = action;
  toggle.setAttribute('aria-label', `${action} ${path}`);
  toggle.dataset.categoryId = category.id;
  toggle.dataset.nextActive = String(isInactive);
  toggle.disabled = true;

  content.append(name, details);
  entry.append(content, toggle);
  item.append(entry);
  return item;
}

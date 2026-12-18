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
  {
    registerCategory,
    listCategories,
    changeCategoryActivation,
    renameCategory,
    onCategoriesLoaded,
  },
) {
  const form = section.querySelector('#category-form');
  const fields = section.querySelector('#category-fields');
  const parentSelect = section.querySelector('#category-parent');
  const saveStatus = section.querySelector('#category-save-status');
  const list = section.querySelector('#category-list');
  const listStatus = section.querySelector('#category-list-status');
  const actionStatus = section.querySelector('#category-action-status');
  const retry = section.querySelector('#category-retry');
  const renameDialog = section.querySelector('#category-rename-dialog');
  const renameForm = section.querySelector('#category-rename-form');
  const renameFields = section.querySelector('#category-rename-fields');
  const renameName = section.querySelector('#category-rename-name');
  const renameStatus = section.querySelector('#category-rename-status');
  const cancelRename = section.querySelector('#category-rename-cancel');
  let editingCategoryId;

  function setBusy(busy) {
    fields.disabled = busy;
    for (const button of list.querySelectorAll('button[data-category-id]')) {
      button.disabled = busy;
    }
  }

  function focusCategoryAction(categoryId, action) {
    list
      .querySelector(`button[data-category-id="${categoryId}"][data-category-action="${action}"]`)
      ?.focus({ preventScroll: true });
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

    const { categoryId, categoryAction, categoryName, nextActive } = button.dataset;
    if (categoryAction === 'rename') {
      editingCategoryId = categoryId;
      renameName.value = categoryName;
      renameStatus.textContent = '';
      renameStatus.classList.remove('feedback-error');
      renameDialog.showModal();
      renameName.select();
      return;
    }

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
        focusCategoryAction(categoryId, categoryAction);
      }
    }
  });

  cancelRename.addEventListener('click', () => renameDialog.close());
  renameDialog.addEventListener('cancel', (event) => {
    if (renameFields.disabled) {
      event.preventDefault();
    }
  });

  renameForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fields.disabled) {
      return;
    }

    setBusy(true);
    renameFields.disabled = true;
    renameStatus.classList.remove('feedback-error');
    renameStatus.textContent = 'Salvando nome…';

    try {
      await renameCategory(editingCategoryId, renameName.value);
      actionStatus.classList.remove('feedback-error');
      actionStatus.textContent = 'Categoria renomeada.';
      await refreshCategories();
      renameDialog.close();
    } catch (error) {
      renameStatus.classList.add('feedback-error');
      renameStatus.textContent =
        SAVE_ERROR_MESSAGES.get(error?.message) ??
        'Não foi possível renomear a categoria. Tente novamente.';
    } finally {
      renameFields.disabled = false;
      setBusy(false);
      if (renameDialog.open) {
        renameName.focus();
      } else {
        focusCategoryAction(editingCategoryId, 'rename');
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
  const actions = document.createElement('div');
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

  const rename = createCategoryAction('Renomear', 'rename', path, category.id);
  rename.dataset.categoryName = category.name;
  rename.setAttribute('aria-haspopup', 'dialog');
  const toggle = createCategoryAction(action, 'activation', path, category.id);
  toggle.dataset.nextActive = String(isInactive);

  actions.className = 'category-actions';
  actions.append(rename, toggle);

  content.append(name, details);
  entry.append(content, actions);
  item.append(entry);
  return item;
}

function createCategoryAction(label, action, path, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-button';
  button.textContent = label;
  button.setAttribute('aria-label', `${label} ${path}`);
  button.dataset.categoryId = id;
  button.dataset.categoryAction = action;
  button.disabled = true;
  return button;
}

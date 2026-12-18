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

const MOVE_ERROR_MESSAGES = new Map([
  ['Category cannot be its own parent', 'Escolha outra categoria superior.'],
  ['Category cannot be moved below a descendant', 'Escolha uma superior fora deste ramo.'],
  [
    'Category compatibility exceeds parent compatibility',
    'A categoria superior precisa aceitar os tipos da categoria movida.',
  ],
  ['Parent category does not exist', 'Escolha uma categoria superior cadastrada.'],
]);

const nameCollator = new Intl.Collator('pt-BR');

export function renderCategories(
  section,
  {
    registerCategory,
    listCategories,
    changeCategoryActivation,
    renameCategory,
    moveCategory,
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
  const editDialog = section.querySelector('#category-edit-dialog');
  const editTitle = section.querySelector('#category-edit-title');
  const editForm = section.querySelector('#category-edit-form');
  const editFields = section.querySelector('#category-edit-fields');
  const editNameField = section.querySelector('#category-edit-name-field');
  const editName = section.querySelector('#category-rename-name');
  const editParentField = section.querySelector('#category-edit-parent-field');
  const editParent = section.querySelector('#category-move-parent');
  const moveWarning = section.querySelector('#category-move-warning');
  const editSubmit = section.querySelector('#category-edit-submit');
  const editStatus = section.querySelector('#category-edit-status');
  const cancelEdit = section.querySelector('#category-edit-cancel');
  let editingCategoryId;
  let editingAction;
  let hierarchy = [];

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

  function showMoveWarning() {
    const parentId = editParent.value;
    const categories = hierarchy.map(({ category }) => category);
    moveWarning.textContent =
      parentId && !isCategoryAvailable(parentId, categories)
        ? 'A categoria ficará indisponível para novos lançamentos. Os vínculos existentes serão preservados.'
        : '';
  }

  function setMoveDestinations(category) {
    const branch = new Set([category.id]);
    const options = document.createDocumentFragment();
    for (const { category: candidate, path } of hierarchy) {
      if (branch.has(candidate.parentId)) {
        branch.add(candidate.id);
      }
      if (!branch.has(candidate.id)) {
        options.append(new Option(path, candidate.id));
      }
    }
    editParent.replaceChildren(editParent.options[0], options);
    editParent.value = category.parentId ?? '';
    showMoveWarning();
  }

  function openCategoryEditor(categoryId, action) {
    const entry = hierarchy.find(({ category }) => category.id === categoryId);
    if (!entry) {
      return;
    }

    editingCategoryId = categoryId;
    editingAction = action;
    const isMove = action === 'move';
    editTitle.textContent = isMove ? 'Mover categoria' : 'Renomear categoria';
    editSubmit.textContent = isMove ? 'Mover categoria' : 'Salvar nome';
    editNameField.hidden = isMove;
    editName.disabled = isMove;
    editParentField.hidden = !isMove;
    editParent.disabled = !isMove;
    editStatus.textContent = '';
    editStatus.classList.remove('feedback-error');

    if (isMove) {
      setMoveDestinations(entry.category);
      editDialog.showModal();
      editParent.focus();
    } else {
      editName.value = entry.category.name;
      editDialog.showModal();
      editName.focus();
      editName.select();
    }
  }

  async function refreshCategories() {
    retry.hidden = true;
    listStatus.textContent = 'Carregando categorias…';

    try {
      const categories = await listCategories();
      hierarchy = updateCategoryViews(categories, list, parentSelect);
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

    const { categoryId, categoryAction, nextActive } = button.dataset;
    if (categoryAction !== 'activation') {
      openCategoryEditor(categoryId, categoryAction);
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

  editParent.addEventListener('change', showMoveWarning);
  cancelEdit.addEventListener('click', () => editDialog.close());
  editDialog.addEventListener('cancel', (event) => {
    if (editFields.disabled) {
      event.preventDefault();
    }
  });

  editForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fields.disabled) {
      return;
    }

    const isMove = editingAction === 'move';
    const input = isMove ? editParent : editName;
    const change = isMove ? moveCategory : renameCategory;
    const value = isMove ? editParent.value || null : editName.value;
    setBusy(true);
    editFields.disabled = true;
    editStatus.classList.remove('feedback-error');
    editStatus.textContent = 'Salvando alteração…';

    try {
      await change(editingCategoryId, value);
      actionStatus.classList.remove('feedback-error');
      actionStatus.textContent = isMove ? 'Categoria movida.' : 'Categoria renomeada.';
      await refreshCategories();
      editDialog.close();
    } catch (error) {
      editStatus.classList.add('feedback-error');
      editStatus.textContent =
        (isMove ? MOVE_ERROR_MESSAGES.get(error?.message) : undefined) ??
        SAVE_ERROR_MESSAGES.get(error?.message) ??
        'Não foi possível salvar a alteração. Tente novamente.';
    } finally {
      editFields.disabled = false;
      setBusy(false);
      if (editDialog.open) {
        input.focus();
      } else {
        focusCategoryAction(editingCategoryId, editingAction);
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
  rename.setAttribute('aria-haspopup', 'dialog');
  const move = createCategoryAction('Mover', 'move', path, category.id);
  move.setAttribute('aria-haspopup', 'dialog');
  const toggle = createCategoryAction(action, 'activation', path, category.id);
  toggle.dataset.nextActive = String(isInactive);

  actions.className = 'category-actions';
  actions.append(rename, move, toggle);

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

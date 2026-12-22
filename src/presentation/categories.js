import { isCategoryAvailable, listCategoryDescendants } from '../domain/categories/category.js';
import { renderCategoryMergeDialog } from './category-merge-dialog.js';
import { renderCategoryTemplateDialog } from './category-template-dialog.js';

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
  ['Parent category is in the trash', 'A categoria superior está na lixeira.'],
]);

const MOVE_ERROR_MESSAGES = new Map([
  ['Category cannot be its own parent', 'Escolha outra categoria superior.'],
  ['Category cannot be moved below a descendant', 'Escolha uma superior fora deste ramo.'],
  ['Category cannot be moved within the trashed branch', 'Escolha um destino fora deste ramo.'],
  [
    'Category compatibility exceeds parent compatibility',
    'A categoria superior precisa aceitar os tipos da categoria movida.',
  ],
  ['Parent category does not exist', 'Escolha uma categoria superior cadastrada.'],
  ['Parent category is in the trash', 'Escolha uma categoria superior fora da lixeira.'],
]);

const nameCollator = new Intl.Collator('pt-BR');
const TRASH_CHANGED_MESSAGE = 'A hierarquia mudou. Feche e reabra a confirmação.';
const TRASH_ERROR_MESSAGES = new Map([
  ['Category with children cannot be trashed', TRASH_CHANGED_MESSAGE],
  ['Category branch changed since confirmation', TRASH_CHANGED_MESSAGE],
  ['Category children changed since confirmation', TRASH_CHANGED_MESSAGE],
  ['Parent category does not exist', 'A categoria superior original não foi encontrada.'],
  ['Parent category is in the trash', 'Restaure a categoria superior primeiro.'],
  ['Category is in the trash', 'A categoria está na lixeira.'],
]);

export function renderCategories(
  section,
  {
    applyBasicCategoryTemplate,
    registerCategory,
    listCategories,
    changeCategoryActivation,
    renameCategory,
    moveCategory,
    trashCategory,
    trashCategoryBranch,
    moveChildrenAndTrashCategory,
    previewCategoryMerge,
    mergeCategories,
    restoreCategory,
    onCategoriesLoaded,
    onCategoriesMerged,
  },
) {
  const form = section.querySelector('#category-form');
  const fields = section.querySelector('#category-fields');
  const parentSelect = section.querySelector('#category-parent');
  const saveStatus = section.querySelector('#category-save-status');
  const list = section.querySelector('#category-list');
  const trash = section.querySelector('#category-trash');
  const trashList = section.querySelector('#category-trash-list');
  const listStatus = section.querySelector('#category-list-status');
  const actionStatus = section.querySelector('#category-action-status');
  const retry = section.querySelector('#category-retry');
  const templateButton = section.querySelector('#category-template-open');
  const editDialog = section.querySelector('#category-edit-dialog');
  const editTitle = section.querySelector('#category-edit-title');
  const editForm = section.querySelector('#category-edit-form');
  const editFields = section.querySelector('#category-edit-fields');
  const editNameField = section.querySelector('#category-edit-name-field');
  const editName = section.querySelector('#category-rename-name');
  const editParentField = section.querySelector('#category-edit-parent-field');
  const editParent = section.querySelector('#category-move-parent');
  const moveWarning = section.querySelector('#category-move-warning');
  const trashWarning = section.querySelector('#category-trash-warning');
  const trashModeField = section.querySelector('#category-trash-mode-field');
  const trashMode = section.querySelector('#category-trash-mode');
  const trashPreview = section.querySelector('#category-trash-preview');
  const trashPreviewList = section.querySelector('#category-trash-preview-list');
  const trashDestinations = section.querySelector('#category-trash-destinations');
  const trashDestinationFields = section.querySelector('#category-trash-destination-fields');
  const editSubmit = section.querySelector('#category-edit-submit');
  const editStatus = section.querySelector('#category-edit-status');
  const cancelEdit = section.querySelector('#category-edit-cancel');
  let editingCategoryId;
  let editingAction;
  let hierarchy = [];
  let confirmedDescendantIds;

  renderCategoryTemplateDialog(section, {
    applyTemplate: applyBasicCategoryTemplate,
    onApplied: async () => {
      actionStatus.classList.remove('feedback-error');
      actionStatus.textContent = 'Modelo Básico aplicado.';
      await loadCategories();
    },
    onUnavailable: loadCategories,
    onDismissed: () =>
      (templateButton.hidden ? form.elements.namedItem('name') : templateButton).focus({
        preventScroll: true,
      }),
  });

  const openMergeDialog = renderCategoryMergeDialog(section, {
    previewCategoryMerge,
    mergeCategories,
    onMerged: async () => {
      actionStatus.classList.remove('feedback-error');
      actionStatus.textContent = 'Categorias mescladas. A origem foi enviada à lixeira.';
      await Promise.all([loadCategories(), onCategoriesMerged()]);
    },
    onChanged: loadCategories,
    onDismissed: (id, merged) => focusCategoryAction(id, merged ? 'restore' : 'merge'),
  });

  const editorActions = {
    rename: {
      title: 'Renomear categoria',
      submit: 'Salvar nome',
      success: 'Categoria renomeada.',
      focusTarget: editName,
      apply: (id) => renameCategory(id, editName.value),
    },
    move: {
      title: 'Mover categoria',
      submit: 'Mover categoria',
      success: 'Categoria movida.',
      focusTarget: editParent,
      apply: (id) => moveCategory(id, editParent.value || null),
    },
    trash: {
      title: 'Excluir categoria',
      submit: 'Enviar à lixeira',
      success: 'Categoria enviada à lixeira.',
      focusTarget: cancelEdit,
      apply: applyTrash,
    },
  };

  function setBusy(busy) {
    fields.disabled = busy;
    templateButton.disabled = busy;
    for (const button of section.querySelectorAll('button[data-category-id]')) {
      button.disabled = busy;
    }
  }

  function focusCategoryAction(categoryId, action) {
    section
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
      if (!branch.has(candidate.id) && candidate.isDeleted !== true) {
        options.append(new Option(path, candidate.id));
      }
    }
    editParent.replaceChildren(editParent.options[0], options);
    editParent.value = category.parentId ?? '';
    showMoveWarning();
  }

  function applyTrash(id) {
    if (trashMode.value === 'move') {
      const destinations = Array.from(trashDestinations.querySelectorAll('select'), (select) => ({
        id: select.dataset.categoryId,
        parentId: select.value === 'root' ? null : select.value,
      }));
      return moveChildrenAndTrashCategory(id, destinations);
    }
    if (confirmedDescendantIds === undefined) {
      return trashCategory(id);
    }
    return trashCategoryBranch(id, confirmedDescendantIds);
  }

  function showTrashMode() {
    const isMoving = trashMode.value === 'move';
    trashPreview.hidden = isMoving;
    trashDestinations.hidden = !isMoving;
    trashDestinations.disabled = !isMoving;
    editSubmit.textContent = isMoving ? 'Mover e enviar à lixeira' : 'Enviar ramo à lixeira';
    editStatus.textContent = '';
    editStatus.classList.remove('feedback-error');
  }

  function setTrashDestinations(children, candidates, categories) {
    const decisions = document.createDocumentFragment();
    const destinations = candidates.map(({ category, path }) => ({
      category,
      label: isCategoryAvailable(category.id, categories) ? path : `${path} (indisponível)`,
    }));

    for (const { category, path } of children) {
      const field = document.createElement('div');
      const label = document.createElement('label');
      const select = document.createElement('select');
      const placeholder = new Option('Selecione um destino', '', true, true);
      placeholder.disabled = true;
      field.className = 'field';
      select.id = `trash-destination-${category.id}`;
      select.dataset.categoryId = category.id;
      select.required = true;
      label.htmlFor = select.id;
      label.textContent = `Destino de ${path}`;
      select.append(placeholder, new Option('Sem categoria superior (raiz)', 'root'));

      for (const destination of destinations) {
        const superior = destination.category;
        if (
          superior.compatibility === 'both' ||
          superior.compatibility === category.compatibility
        ) {
          select.append(new Option(destination.label, superior.id));
        }
      }
      field.append(label, select);
      decisions.append(field);
    }

    trashDestinationFields.replaceChildren(decisions);
    trashModeField.hidden = false;
    trashMode.disabled = false;
  }

  function showTrashPreview(entry) {
    trashWarning.textContent = `Enviar “${entry.path}” à lixeira? Os lançamentos vinculados serão preservados.`;
    editDialog.setAttribute('aria-describedby', trashWarning.id);

    const categories = hierarchy.map(({ category }) => category);
    const descendants = listCategoryDescendants(entry.category.id, categories);
    if (descendants.length === 0) {
      return;
    }

    confirmedDescendantIds = descendants
      .filter((category) => category.isDeleted !== true)
      .map((category) => category.id);
    const affectedIds = new Set([entry.category.id, ...confirmedDescendantIds]);
    const items = document.createDocumentFragment();
    for (const { category, path } of hierarchy) {
      if (affectedIds.has(category.id)) {
        const item = document.createElement('li');
        item.textContent = path;
        items.append(item);
      }
    }
    trashPreviewList.replaceChildren(items);

    const children = hierarchy.filter(
      ({ category }) => category.parentId === entry.category.id && category.isDeleted !== true,
    );
    if (children.length > 0) {
      const branchIds = new Set([entry.category.id, ...descendants.map(({ id }) => id)]);
      const candidates = hierarchy.filter(
        ({ category }) => !branchIds.has(category.id) && category.isDeleted !== true,
      );
      setTrashDestinations(children, candidates, categories);
    }
    showTrashMode();
  }

  function openCategoryEditor(categoryId, action) {
    const entry = hierarchy.find(({ category }) => category.id === categoryId);
    if (!entry) {
      return;
    }

    const isMove = action === 'move';
    const isRename = action === 'rename';
    const isTrash = action === 'trash';
    editingCategoryId = categoryId;
    editingAction = action;
    const editor = editorActions[action];
    editTitle.textContent = editor.title;
    editSubmit.textContent = editor.submit;
    editNameField.hidden = !isRename;
    editName.disabled = !isRename;
    editParentField.hidden = !isMove;
    editParent.disabled = !isMove;
    trashWarning.hidden = !isTrash;
    trashModeField.hidden = true;
    trashMode.disabled = true;
    trashMode.value = 'branch';
    trashPreview.hidden = true;
    trashDestinations.hidden = true;
    trashDestinations.disabled = true;
    confirmedDescendantIds = undefined;
    editDialog.removeAttribute('aria-describedby');
    editStatus.textContent = '';
    editStatus.classList.remove('feedback-error');

    if (isMove) {
      setMoveDestinations(entry.category);
    } else if (isRename) {
      editName.value = entry.category.name;
    } else {
      showTrashPreview(entry);
    }
    editDialog.showModal();
    editor.focusTarget.focus();
    if (isRename) {
      editName.select();
    }
  }

  async function refreshCategories() {
    retry.hidden = true;
    listStatus.textContent = 'Carregando categorias…';

    try {
      const categories = await listCategories();
      hierarchy = updateCategoryViews(categories, list, parentSelect, trashList);
      templateButton.hidden = categories.length !== 0;
      trash.hidden = trashList.childElementCount === 0;
      onCategoriesLoaded(hierarchy);
      listStatus.textContent = list.childElementCount === 0 ? 'Nenhuma categoria cadastrada.' : '';
    } catch {
      templateButton.hidden = true;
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

  section.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-category-id]');
    if (!button || fields.disabled) {
      return;
    }

    const { categoryId, categoryAction, nextActive } = button.dataset;
    if (categoryAction === 'merge') {
      const entry = hierarchy.find(({ category }) => category.id === categoryId);
      const categories = hierarchy.map(({ category }) => category);
      const sourceBranch = new Set(
        listCategoryDescendants(categoryId, categories).map(({ id }) => id),
      );
      sourceBranch.add(categoryId);
      const destinations = hierarchy.filter(
        ({ category }) =>
          !sourceBranch.has(category.id) && isCategoryAvailable(category.id, categories),
      );
      openMergeDialog(entry, destinations);
      return;
    }

    if (Object.hasOwn(editorActions, categoryAction)) {
      openCategoryEditor(categoryId, categoryAction);
      return;
    }

    const isRestore = categoryAction === 'restore';
    setBusy(true);
    actionStatus.classList.remove('feedback-error');
    actionStatus.textContent = 'Atualizando categoria…';

    try {
      if (isRestore) {
        await restoreCategory(categoryId);
        actionStatus.textContent = 'Categoria restaurada.';
      } else {
        const category = await changeCategoryActivation(categoryId, nextActive === 'true');
        actionStatus.textContent = category.isActive
          ? 'Categoria ativada.'
          : 'Categoria desativada.';
      }
      await refreshCategories();
    } catch (error) {
      actionStatus.classList.add('feedback-error');
      actionStatus.textContent = isRestore
        ? (TRASH_ERROR_MESSAGES.get(error?.message) ??
          SAVE_ERROR_MESSAGES.get(error?.message) ??
          'Não foi possível restaurar a categoria. Tente novamente.')
        : 'Não foi possível atualizar a categoria. Tente novamente.';
    } finally {
      setBusy(false);
      if (document.activeElement === document.body || document.activeElement === button) {
        focusCategoryAction(
          categoryId,
          isRestore && !button.isConnected ? 'rename' : categoryAction,
        );
      }
    }
  });

  editParent.addEventListener('change', showMoveWarning);
  trashMode.addEventListener('change', showTrashMode);
  cancelEdit.addEventListener('click', () => editDialog.close());
  editDialog.addEventListener('close', () => {
    focusCategoryAction(editingCategoryId, editingAction);
  });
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

    const editor = editorActions[editingAction];
    const isReorganizing = editingAction === 'trash' && trashMode.value === 'move';
    setBusy(true);
    editFields.disabled = true;
    editStatus.classList.remove('feedback-error');
    editStatus.textContent = 'Salvando alteração…';

    try {
      await editor.apply(editingCategoryId);
      actionStatus.classList.remove('feedback-error');
      actionStatus.textContent = isReorganizing
        ? 'Subcategorias movidas. Categoria superior enviada à lixeira.'
        : editor.success;
      await refreshCategories();
      editDialog.close();
    } catch (error) {
      const trashError = TRASH_ERROR_MESSAGES.get(error?.message);
      editStatus.classList.add('feedback-error');
      editStatus.textContent =
        (editingAction === 'move' || isReorganizing
          ? MOVE_ERROR_MESSAGES.get(error?.message)
          : undefined) ??
        trashError ??
        SAVE_ERROR_MESSAGES.get(error?.message) ??
        'Não foi possível salvar a alteração. Tente novamente.';
      if (trashError === TRASH_CHANGED_MESSAGE) {
        await refreshCategories();
      }
    } finally {
      editFields.disabled = false;
      setBusy(false);
      if (editDialog.open) {
        editor.focusTarget.focus();
      } else {
        focusCategoryAction(
          editingCategoryId,
          editingAction === 'trash' ? 'restore' : editingAction,
        );
      }
    }
  });

  void loadCategories();
}

function updateCategoryViews(categories, list, parentSelect, trashList) {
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
  const trashedEntries = document.createDocumentFragment();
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
    hierarchy.push({ category, path });
    if (category.isDeleted === true) {
      const item = document.createElement('li');
      item.className = 'category-entry';
      const name = document.createElement('strong');
      name.textContent = path;
      item.append(name, createCategoryAction('Restaurar', 'restore', path, category.id));
      trashedEntries.append(item);
      queueChildren(category.id, destination, path, depth + 1);
      continue;
    }

    const item = renderCategory(category, path, depth, categories);
    destination.append(item);
    options.append(new Option(path, category.id));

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
  parentSelect.value = selectedParent;
  if (parentSelect.selectedIndex === -1) {
    parentSelect.value = '';
  }
  list.replaceChildren(entries);
  trashList.replaceChildren(trashedEntries);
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
  const trash = createCategoryAction('Excluir', 'trash', path, category.id);
  trash.setAttribute('aria-haspopup', 'dialog');

  actions.className = 'category-actions';
  const merge = createCategoryAction('Mesclar', 'merge', path, category.id);
  merge.setAttribute('aria-haspopup', 'dialog');
  actions.append(rename, move, toggle, trash, merge);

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

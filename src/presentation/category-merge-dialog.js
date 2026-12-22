const BRANCH_CONFLICT_MESSAGES = {
  blankName: 'Informe um nome para a subcategoria.',
  invalidParent: 'Escolha uma superior disponível que aceite os tipos da subcategoria.',
  reservedName: 'O nome já está reservado no destino escolhido.',
};

const TYPE_LABELS = { income: 'receitas', expense: 'despesas' };

export function renderCategoryMergeDialog(
  section,
  { previewCategoryMerge, mergeCategories, onMerged, onChanged, onDismissed },
) {
  const dialog = section.querySelector('#category-merge-dialog');
  const form = section.querySelector('#category-merge-form');
  const fields = section.querySelector('#category-merge-fields');
  const source = section.querySelector('#category-merge-source');
  const destination = section.querySelector('#category-merge-destination');
  const preview = section.querySelector('#category-merge-preview');
  const summary = section.querySelector('#category-merge-summary');
  const entries = section.querySelector('#category-merge-entries');
  const branches = section.querySelector('#category-merge-branches');
  const retained = section.querySelector('#category-merge-retained');
  const resolutions = section.querySelector('#category-merge-resolutions');
  const resolutionFields = section.querySelector('#category-merge-resolution-fields');
  const update = section.querySelector('#category-merge-update');
  const submit = section.querySelector('#category-merge-submit');
  const cancel = section.querySelector('#category-merge-cancel');
  const status = section.querySelector('#category-merge-status');
  const branchEditors = new Map();
  const transactionEditors = new Map();
  let destinations;
  let sourceId;
  let plan;
  let previewRequest = 0;
  let merged;

  function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('feedback-error', isError);
  }

  function resetPreview() {
    plan = undefined;
    preview.hidden = true;
    submit.disabled = true;
  }

  function resetResolutions() {
    branchEditors.clear();
    transactionEditors.clear();
    resolutionFields.replaceChildren();
    resolutions.hidden = true;
    resolutions.disabled = false;
  }

  function readResolutions() {
    return {
      branches: [...branchEditors]
        .filter(([, { name, parent }]) => name.value || parent.value)
        .map(([id, { name, parent }]) => ({
          id,
          name: name.value || undefined,
          parentId: parent.value === 'root' ? null : parent.value || undefined,
        })),
      transactions: [...transactionEditors]
        .filter(([, { target }]) => target.value)
        .map(([type, { target }]) => ({ type, destinationId: target.value })),
    };
  }

  function showResolutions(nextPlan) {
    for (const { feedback } of [...branchEditors.values(), ...transactionEditors.values()]) {
      feedback.textContent = '';
    }
    for (const conflict of nextPlan.branchConflicts) {
      if (!branchEditors.has(conflict.id)) {
        const editor = createBranchEditor(conflict, destinations, nextPlan.destinationId);
        branchEditors.set(conflict.id, editor);
        resolutionFields.append(editor.group);
      }
      branchEditors.get(conflict.id).feedback.textContent = conflict.reasons
        .map((reason) => BRANCH_CONFLICT_MESSAGES[reason])
        .join(' ');
    }
    for (const { type, count } of nextPlan.transactionConflicts) {
      if (!transactionEditors.has(type)) {
        const editor = createTransactionEditor(type, destinations);
        transactionEditors.set(type, editor);
        resolutionFields.append(editor.group);
      }
      const { feedback, target } = transactionEditors.get(type);
      const quantity = count === 1 ? '1 lançamento' : `${count} lançamentos`;
      feedback.textContent =
        target.options.length > 1
          ? `Escolha um destino para ${quantity} de ${TYPE_LABELS[type]}.`
          : `Nenhuma categoria disponível aceita ${TYPE_LABELS[type]}. Escolha outro destino principal.`;
    }
    resolutions.hidden = branchEditors.size === 0 && transactionEditors.size === 0;
  }

  async function showStalePlan() {
    resetPreview();
    destination.disabled = true;
    resolutions.disabled = true;
    showStatus('Os dados mudaram. Feche e reabra a mesclagem para revisar a prévia.', true);
    await onChanged();
  }

  async function refreshPreview() {
    const request = ++previewRequest;
    const destinationId = destination.value;
    resetPreview();
    showStatus('');
    if (!destinationId) {
      return;
    }

    resolutions.disabled = true;
    showStatus('Carregando prévia da mesclagem…');
    try {
      const nextPlan = await previewCategoryMerge(sourceId, destinationId, readResolutions());
      if (request !== previewRequest || !dialog.open) {
        return;
      }
      source.textContent = `Origem: ${nextPlan.sourcePath}`;
      showResolutions(nextPlan);
      if (nextPlan.confirmation === null) {
        showStatus('Resolva os conflitos e atualize a prévia para confirmar a mesclagem.');
        return;
      }
      plan = nextPlan;
      const count = plan.transactions.length;
      const transfer =
        count === 1 ? '1 lançamento será transferido' : `${count} lançamentos serão transferidos`;
      summary.textContent = `${transfer}. ${plan.sourcePath} irá para a lixeira.`;
      const items = document.createDocumentFragment();
      for (const { description, competenceDate, type, destinationPath } of plan.transactions) {
        const item = document.createElement('li');
        const date = competenceDate.split('-').reverse().join('/');
        item.textContent = `${description} · ${date} · ${type === 'income' ? 'Receita' : 'Despesa'} · Destino ${destinationPath}`;
        items.append(item);
      }
      entries.replaceChildren(items);
      entries.hidden = count === 0;
      showCategoryList(
        branches,
        plan.branches.map(({ fromPath, toPath }) => `${fromPath} para ${toPath}`),
      );
      showCategoryList(retained, plan.retainedInTrash);
      preview.hidden = false;
      submit.disabled = false;
      showStatus('');
    } catch (error) {
      if (request === previewRequest && dialog.open) {
        if (error instanceof RangeError) {
          await showStalePlan();
        } else {
          showStatus('Não foi possível montar a prévia. Tente novamente.', true);
        }
      }
    } finally {
      if (request === previewRequest && !destination.disabled) {
        resolutions.disabled = false;
      }
    }
  }

  destination.addEventListener('change', () => {
    resetResolutions();
    void refreshPreview();
  });
  resolutionFields.addEventListener('input', () => {
    resetPreview();
    showStatus('Atualize a prévia para revisar suas escolhas.');
  });
  update.addEventListener('click', refreshPreview);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!plan || fields.disabled) {
      return;
    }

    fields.disabled = true;
    showStatus('Mesclando categorias…');
    try {
      await mergeCategories(plan);
      merged = true;
      await onMerged();
      dialog.close();
    } catch (error) {
      if (error instanceof RangeError) {
        await showStalePlan();
      } else {
        showStatus('Não foi possível salvar a mesclagem. Tente novamente.', true);
      }
    } finally {
      fields.disabled = false;
      if (dialog.open) {
        (submit.disabled ? cancel : submit).focus();
      }
    }
  });

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (fields.disabled) {
      event.preventDefault();
    }
  });
  dialog.addEventListener('close', () => {
    onDismissed(sourceId, merged);
  });

  return ({ category, path }, choices) => {
    previewRequest++;
    destinations = choices;
    sourceId = category.id;
    merged = false;
    source.textContent = `Origem: ${path}`;
    const options = document.createDocumentFragment();
    for (const entry of destinations) {
      options.append(new Option(entry.path, entry.category.id));
    }
    destination.replaceChildren(destination.options[0], options);
    destination.value = '';
    destination.disabled = destinations.length === 0;
    resetResolutions();
    resetPreview();
    showStatus(destination.disabled ? 'Nenhuma outra categoria está disponível como destino.' : '');
    dialog.showModal();
    (destination.disabled ? cancel : destination).focus();
  };
}

function showCategoryList(group, paths) {
  const items = document.createDocumentFragment();
  for (const path of paths.toSorted((first, second) => first.localeCompare(second, 'pt-BR'))) {
    const item = document.createElement('li');
    item.textContent = path;
    items.append(item);
  }
  group.querySelector('ul').replaceChildren(items);
  group.hidden = paths.length === 0;
}

function createBranchEditor({ id, fromPath, compatibility }, destinations, principalId) {
  const group = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = fromPath;
  const name = document.createElement('input');
  name.type = 'text';
  const parent = document.createElement('select');
  parent.append(new Option('Destino principal', ''), new Option('Raiz', 'root'));
  appendCompatibleOptions(parent, destinations, compatibility, principalId);
  const feedback = document.createElement('p');
  feedback.className = 'feedback feedback-error';
  feedback.id = `category-merge-branch-feedback-${id}`;
  name.setAttribute('aria-describedby', feedback.id);
  parent.setAttribute('aria-describedby', feedback.id);
  group.append(
    legend,
    labeledField(name, `category-merge-name-${id}`, `Novo nome de ${fromPath} (opcional)`),
    labeledField(parent, `category-merge-parent-${id}`, `Superior de ${fromPath}`),
    feedback,
  );
  return { group, name, parent, feedback };
}

function createTransactionEditor(type, destinations) {
  const target = document.createElement('select');
  target.append(new Option('Escolha uma categoria', ''));
  appendCompatibleOptions(target, destinations, type);
  const feedback = document.createElement('p');
  feedback.className = 'feedback feedback-error';
  feedback.id = `category-merge-transaction-feedback-${type}`;
  target.setAttribute('aria-describedby', feedback.id);
  const group = labeledField(
    target,
    `category-merge-transaction-${type}`,
    `Destino das ${TYPE_LABELS[type]}`,
  );
  group.append(feedback);
  return { group, target, feedback };
}

function appendCompatibleOptions(select, destinations, compatibility, excludedId) {
  for (const { category, path } of destinations) {
    if (
      category.id !== excludedId &&
      (category.compatibility === 'both' || category.compatibility === compatibility)
    ) {
      select.append(new Option(path, category.id));
    }
  }
}

function labeledField(control, id, text) {
  const field = document.createElement('div');
  field.className = 'field';
  const label = document.createElement('label');
  control.id = id;
  label.htmlFor = id;
  label.textContent = text;
  field.append(label, control);
  return field;
}

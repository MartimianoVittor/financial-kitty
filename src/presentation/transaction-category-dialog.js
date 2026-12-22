const UNCATEGORIZED = 'Sem categoria';
const PICK_DESTINATION = 'choose';

export function renderTransactionCategoryDialog(
  root,
  { previewTransactionReclassification, reclassifyTransaction, onSaved, onDismissed },
) {
  const dialog = root.querySelector('#transaction-category-dialog');
  const form = root.querySelector('#transaction-category-change-form');
  const fields = root.querySelector('#transaction-category-change-fields');
  const entry = root.querySelector('#transaction-category-change-entry');
  const current = root.querySelector('#transaction-current-category');
  const destination = root.querySelector('#transaction-new-category');
  const submit = root.querySelector('#transaction-category-change-submit');
  const cancel = root.querySelector('#transaction-category-change-cancel');
  const status = root.querySelector('#transaction-category-change-error');
  let transactionId;
  let requestId = 0;
  let choices = new Map();

  function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('feedback-error', isError);
  }

  function updateSubmit() {
    const choice = choices.get(destination.value);
    submit.disabled = typeof choice?.confirmation !== 'string';
  }

  async function loadPreview(message = '') {
    const loading = ++requestId;
    choices = new Map();
    destination.disabled = true;
    submit.disabled = true;
    showStatus('Carregando categorias disponíveis…');
    try {
      const preview = await previewTransactionReclassification(transactionId);
      if (!dialog.open || loading !== requestId) {
        return;
      }
      const { currentCategory, description, type, competenceDate } = preview;
      const date = competenceDate.split('-').reverse().join('/');
      entry.textContent = `${description} · ${type === 'income' ? 'Receita' : 'Despesa'} · ${date}`;
      current.textContent = `Categoria atual: ${currentLabel(currentCategory)}`;
      const options = document.createDocumentFragment();
      const placeholder = new Option('Escolha uma categoria', PICK_DESTINATION);
      placeholder.disabled = true;
      options.append(placeholder);
      const ordered = preview.destinations.toSorted((first, second) =>
        (first.path ?? '').localeCompare(second.path ?? '', 'pt-BR'),
      );
      for (const choice of ordered) {
        const value = choice.categoryId ?? '';
        choices.set(value, choice);
        options.append(new Option(choice.path ?? UNCATEGORIZED, value));
      }
      destination.replaceChildren(options);
      destination.value =
        currentCategory.state === 'available' || currentCategory.state === 'uncategorized'
          ? (currentCategory.categoryId ?? '')
          : PICK_DESTINATION;
      destination.disabled = false;
      updateSubmit();
      showStatus(message, Boolean(message));
      if (!fields.disabled) {
        destination.focus();
      }
    } catch {
      if (dialog.open && loading === requestId) {
        showStatus(
          'Não foi possível carregar a classificação. Feche e reabra para tentar novamente.',
          true,
        );
        cancel.focus();
      }
    }
  }

  destination.addEventListener('change', () => {
    updateSubmit();
    showStatus('');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const choice = choices.get(destination.value);
    if (fields.disabled || typeof choice?.confirmation !== 'string') {
      return;
    }

    fields.disabled = true;
    showStatus('Salvando categoria…');
    try {
      await reclassifyTransaction(choice);
      await onSaved(choice);
      dialog.close();
    } catch (error) {
      if (error instanceof RangeError) {
        await loadPreview('Os dados mudaram. Revise a categoria atual e escolha novamente.');
      } else {
        showStatus('Não foi possível salvar a categoria. Tente novamente.', true);
      }
    } finally {
      fields.disabled = false;
      if (dialog.open) {
        (destination.disabled ? cancel : destination).focus();
      }
    }
  });

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (fields.disabled) {
      event.preventDefault();
    }
  });
  dialog.addEventListener('close', () => onDismissed(transactionId));

  return (id) => {
    transactionId = id;
    entry.textContent = '';
    current.textContent = '';
    destination.replaceChildren();
    destination.disabled = true;
    submit.disabled = true;
    dialog.showModal();
    cancel.focus();
    void loadPreview();
  };
}

function currentLabel({ path, state }) {
  if (state === 'trashed') {
    return `${path} (na lixeira)`;
  }
  if (state === 'unavailable') {
    return path ? `${path} (indisponível)` : 'Categoria indisponível';
  }
  return path ?? UNCATEGORIZED;
}

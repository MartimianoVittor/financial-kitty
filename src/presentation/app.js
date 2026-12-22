import { canAssignCategory, CategoryAssignmentError } from '../domain/categories/category.js';
import { renderTransactionCategoryDialog } from './transaction-category-dialog.js';

const DESCRIPTION_SUGGESTIONS = {
  expense: ['Aluguel', 'Conta de luz', 'Supermercado', 'Transporte'],
  income: ['Salário', 'Aula particular', 'Serviço prestado', 'Reembolso'],
};

const integerFormatter = new Intl.NumberFormat('pt-BR');

export function renderApp(
  root,
  {
    parseAmount,
    registerTransaction,
    listTransactions,
    previewTransactionReclassification,
    reclassifyTransaction,
  },
) {
  const form = root.querySelector('#transaction-form');
  const fields = root.querySelector('#transaction-fields');
  const type = root.querySelector('#transaction-type');
  const categorySelect = root.querySelector('#transaction-category');
  const categoryStatus = root.querySelector('#transaction-category-status');
  const description = root.querySelector('#transaction-description');
  const suggestions = root.querySelector('#description-suggestions');
  const amount = root.querySelector('#transaction-amount');
  const dueDateInput = root.querySelector('#transaction-due');
  const dueDetails = root.querySelector('.due-details');
  const saveError = root.querySelector('#save-error');
  const saveStatus = root.querySelector('#save-status');
  const listStatus = root.querySelector('#list-status');
  const retryList = root.querySelector('#retry-list');
  const list = root.querySelector('#transaction-list');
  const changeStatus = root.querySelector('#transaction-category-change-status');
  let transactions = [];
  let categoryHierarchy = [];
  let categoryPaths = new Map();
  let transactionLoadId = 0;

  const openReclassification = renderTransactionCategoryDialog(root, {
    previewTransactionReclassification,
    reclassifyTransaction,
    onSaved: async ({ categoryId, path }) => {
      if (categoryId !== null) {
        categoryPaths.set(categoryId, path);
      }
      await refreshTransactions();
      changeStatus.textContent = 'Categoria do lançamento atualizada.';
    },
    onDismissed: (id) =>
      list.querySelector(`button[data-transaction-id="${id}"]`)?.focus({ preventScroll: true }),
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-transaction-id]');
    if (button) {
      changeStatus.textContent = '';
      openReclassification(button.dataset.transactionId);
    }
  });

  function showSuggestions() {
    const buttons = DESCRIPTION_SUGGESTIONS[type.value].map((suggestion) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'suggestion-button';
      button.textContent = suggestion;
      button.addEventListener('click', () => {
        description.value = suggestion;
        description.focus();
      });
      return button;
    });

    suggestions.replaceChildren(...buttons);
  }

  function showCategoryOptions() {
    const selectedCategory = categorySelect.value;
    const categories = categoryHierarchy.map(({ category }) => category);
    const options = document.createDocumentFragment();
    for (const { category, path } of categoryHierarchy) {
      if (canAssignCategory(category, type.value, categories)) {
        options.append(new Option(path, category.id));
      }
    }
    categorySelect.replaceChildren(categorySelect.options[0], options);
    categorySelect.value = selectedCategory;
    if (categorySelect.selectedIndex === -1) {
      categorySelect.value = '';
      return true;
    }
    return false;
  }

  function refreshTypeFields() {
    showSuggestions();
    showCategoryOptions();
    categoryStatus.textContent = '';
  }

  function showTransactions() {
    const entries = document.createDocumentFragment();
    for (const transaction of transactions) {
      entries.append(renderTransaction(transaction, categoryPaths.get(transaction.categoryId)));
    }
    list.replaceChildren(entries);
  }

  async function refreshTransactions() {
    const loadId = ++transactionLoadId;
    retryList.hidden = true;
    listStatus.textContent = 'Carregando lançamentos…';

    try {
      const loaded = await listTransactions();
      if (loadId !== transactionLoadId) {
        return;
      }
      transactions = loaded;
      showTransactions();
      listStatus.textContent = transactions.length === 0 ? 'Nenhum lançamento cadastrado.' : '';
    } catch {
      if (loadId !== transactionLoadId) {
        return;
      }
      listStatus.textContent = 'Não foi possível carregar os lançamentos.';
      retryList.hidden = false;
    }
  }

  async function loadTransactions() {
    fields.disabled = true;
    await refreshTransactions();
    fields.disabled = false;
  }

  type.addEventListener('change', refreshTypeFields);
  categorySelect.addEventListener('change', () => {
    categoryStatus.textContent = '';
  });
  retryList.addEventListener('click', () => {
    if (!fields.disabled) {
      void loadTransactions();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (fields.disabled) {
      return;
    }

    saveError.textContent = '';
    saveStatus.textContent = '';
    const data = new FormData(form);
    const descriptionText = data.get('description').trim();
    const dueDate = data.get('dueDate') || null;
    const dueTimeZone = data.get('dueTimeZone').trim() || null;

    if (!descriptionText) {
      saveError.textContent = 'Informe uma descrição para o lançamento.';
      description.focus();
      return;
    }

    let amountMinor;
    try {
      amountMinor = parseAmount(data.get('amount').trim().replace(',', '.'));
    } catch {
      saveError.textContent = 'Informe um valor em reais com até duas casas decimais.';
      amount.focus();
      return;
    }

    if (amountMinor <= 0) {
      saveError.textContent = 'Informe um valor maior que zero.';
      amount.focus();
      return;
    }

    if (dueTimeZone && !dueDate) {
      saveError.textContent = 'Informe a data de vencimento para usar um fuso específico.';
      dueDetails.open = true;
      dueDateInput.focus();
      return;
    }

    fields.disabled = true;
    saveStatus.textContent = 'Salvando lançamento…';

    try {
      await registerTransaction({
        type: data.get('type'),
        description: descriptionText,
        amountMinor,
        currency: 'BRL',
        competenceDate: data.get('competenceDate'),
        categoryId: data.get('categoryId') || null,
        dueDate,
        dueTimeZone,
      });
      form.reset();
      dueDetails.open = false;
      refreshTypeFields();
      saveStatus.textContent = 'Lançamento salvo.';
      await refreshTransactions();
    } catch (error) {
      saveStatus.textContent = '';
      saveError.textContent =
        error instanceof CategoryAssignmentError
          ? 'Escolha uma categoria disponível e compatível com o tipo do lançamento.'
          : 'Não foi possível salvar o lançamento. Confira os dados e tente novamente.';
    } finally {
      fields.disabled = false;
    }
  });

  refreshTypeFields();
  void loadTransactions();

  function updateTransactionCategories(hierarchy) {
    categoryHierarchy = hierarchy;
    categoryPaths = new Map(
      hierarchy.map(({ category, path }) => [
        category.id,
        category.isDeleted === true ? `${path} (na lixeira)` : path,
      ]),
    );
    if (showCategoryOptions()) {
      categoryStatus.textContent = 'A categoria selecionada ficou indisponível.';
    }
    showTransactions();
  }

  return { updateTransactionCategories, refreshTransactions };
}

function renderTransaction(transaction, categoryPath) {
  const entry = document.createElement('li');
  entry.className = 'transaction-entry';

  const content = document.createElement('div');
  const name = document.createElement('h3');
  const details = document.createElement('p');
  const amount = document.createElement('strong');
  const reclassify = document.createElement('button');
  const isIncome = transaction.type === 'income';
  const facts = [
    isIncome ? 'Receita' : 'Despesa',
    `Competência ${formatDate(transaction.competenceDate)}`,
  ];

  if (categoryPath) {
    facts.push(categoryPath);
  }

  if (transaction.dueDate) {
    facts.push(`Vencimento ${formatDate(transaction.dueDate)}`);
  }

  if (transaction.dueTimeZone) {
    facts.push(transaction.dueTimeZone);
  }

  name.textContent = transaction.description;
  details.textContent = facts.join(' · ');
  amount.className = isIncome ? 'transaction-amount income' : 'transaction-amount';
  amount.textContent = `${isIncome ? '+' : '−'} ${formatAmount(transaction.originalAmount.amountMinor)}`;

  reclassify.type = 'button';
  reclassify.className = 'secondary-button';
  reclassify.textContent = 'Alterar categoria';
  reclassify.setAttribute('aria-label', `Alterar categoria de ${transaction.description}`);
  reclassify.setAttribute('aria-haspopup', 'dialog');
  reclassify.dataset.transactionId = transaction.id;

  content.append(name, details, reclassify);
  entry.append(content, amount);
  return entry;
}

function formatDate(date) {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

function formatAmount(amountMinor) {
  const digits = String(amountMinor).padStart(3, '0');
  const whole = integerFormatter.format(Number(digits.slice(0, -2)));
  return `R$\u00a0${whole},${digits.slice(-2)}`;
}

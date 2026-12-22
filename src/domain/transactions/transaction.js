import {
  canAssignCategory,
  getCategoryPathDetails,
  isCategoryAvailable,
  normalizeCategoryId,
  validateCategoryAssignment,
} from '../categories/category.js';
import { createTransactionDraft } from './transaction-draft.js';

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function createTransaction(id, input) {
  const normalizedId = normalizeTransactionId(id);
  const draft = createTransactionDraft(input);
  return Object.freeze({ ...draft, id: normalizedId });
}

export function previewTransactionReclassification(transaction, categories) {
  const context = reclassificationContext(transaction, categories);
  const { id, description, type, competenceDate } = transaction;
  const available = categories
    .filter((category) => canAssignCategory(category, type, categories))
    .map(({ id: categoryId }) => reclassificationDestination(context, categoryId, categories));
  return {
    transactionId: id,
    description,
    type,
    competenceDate,
    currentCategory: context.currentCategory,
    destinations: [reclassificationDestination(context, null, categories), ...available],
  };
}

export function reclassifyTransaction(transaction, plan, categories) {
  if (typeof plan.confirmation !== 'string') {
    throw new RangeError('Transaction reclassification requires a change');
  }

  const categoryId = plan.categoryId === null ? null : normalizeCategoryId(plan.categoryId);
  if (categoryId !== null) {
    validateCategoryAssignment(categoryId, transaction.type, categories);
  }
  const context = reclassificationContext(transaction, categories);
  const destination = reclassificationDestination(context, categoryId, categories);
  if (destination.confirmation !== plan.confirmation) {
    throw new RangeError('Transaction reclassification changed since confirmation');
  }

  const updated = { ...transaction };
  if (categoryId === null) {
    delete updated.categoryId;
  } else {
    updated.categoryId = categoryId;
  }
  return Object.freeze(updated);
}

function reclassificationContext(transaction, categories) {
  const { id, description, type, competenceDate } = transaction;
  const categoryId = transaction.categoryId ?? null;
  const record = categories.find((category) => category.id === categoryId);
  const details = record ? getCategoryPathDetails(categoryId, categories) : [];
  let state = 'uncategorized';
  if (record?.isDeleted === true) {
    state = 'trashed';
  } else if (record && isCategoryAvailable(categoryId, categories)) {
    state = 'available';
  } else if (categoryId !== null) {
    state = 'unavailable';
  }
  return {
    id,
    currentCategory: { categoryId, path: reclassificationPath(details), state },
    reviewed: [id, description, type, competenceDate, categoryId, details],
  };
}

function reclassificationDestination(context, categoryId, categories) {
  const details = categoryId === null ? [] : getCategoryPathDetails(categoryId, categories);
  return {
    transactionId: context.id,
    categoryId,
    path: reclassificationPath(details),
    confirmation:
      context.currentCategory.categoryId === categoryId
        ? null
        : JSON.stringify([context.reviewed, categoryId, details]),
  };
}

function reclassificationPath(details) {
  return details.length > 0 ? details.map(({ name }) => name).join(' / ') : null;
}

export function normalizeTransactionId(id) {
  if (typeof id !== 'string') {
    throw new TypeError('Transaction ID must be a string');
  }

  const normalizedId = id.toLowerCase();

  if (!UUID_V4_PATTERN.test(normalizedId)) {
    throw new RangeError('Transaction ID must be a UUID v4');
  }

  return normalizedId;
}

import { createTransactionDraft } from './transaction-draft.js';

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function createTransaction(id, input) {
  const normalizedId = normalizeTransactionId(id);
  const draft = createTransactionDraft(input);
  return Object.freeze({ ...draft, id: normalizedId });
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

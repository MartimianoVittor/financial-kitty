import { createTransaction } from '../../domain/transactions/transaction.js';

export function createLocalTransaction(input) {
  const id = globalThis.crypto.randomUUID();
  return createTransaction(id, input);
}

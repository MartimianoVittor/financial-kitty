import {
  listTransactions,
  registerTransaction,
} from './application/transactions/transaction-use-cases.js';
import { parseMoney } from './domain/money/money.js';
import { openTransactionRepository } from './infrastructure/persistence/indexeddb-transaction-repository.js';
import { renderApp } from './presentation/app.js';

const root = document.querySelector('#app');

if (!root) {
  throw new Error('Application root element not found.');
}

let repositoryPromise;

function getRepository() {
  repositoryPromise ??= openTransactionRepository().catch((error) => {
    repositoryPromise = undefined;
    throw error;
  });

  return repositoryPromise;
}

renderApp(root, {
  parseAmount: (decimalText) => parseMoney(decimalText, 'BRL').amountMinor,
  registerTransaction: async (input) => registerTransaction(input, await getRepository()),
  listTransactions: async () => listTransactions(await getRepository()),
});

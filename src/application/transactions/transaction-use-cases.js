import { compareCalendarDates } from '../../domain/dates/calendar-date.js';
import { createLocalTransaction } from './create-local-transaction.js';

export async function registerTransaction(input, repository) {
  const transaction = createLocalTransaction(input);
  await repository.insert(transaction);
  return transaction;
}

export async function listTransactions(repository) {
  const transactions = await repository.list();

  return [...transactions].sort((first, second) =>
    compareCalendarDates(second.competenceDate, first.competenceDate),
  );
}

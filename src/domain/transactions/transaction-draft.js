import { normalizeCategoryId } from '../categories/category.js';
import { parseCalendarDate } from '../dates/calendar-date.js';
import { createMoney } from '../money/money.js';

export function createTransactionDraft({
  type,
  description,
  amountMinor,
  currency,
  competenceDate,
  dueDate,
  dueTimeZone,
  categoryId,
}) {
  if (typeof type !== 'string') {
    throw new TypeError('Transaction type must be a string');
  }

  if (type !== 'income' && type !== 'expense') {
    throw new RangeError('Transaction type must be income or expense');
  }

  if (typeof description !== 'string') {
    throw new TypeError('Transaction description must be a string');
  }

  const trimmedDescription = description.trim();

  if (trimmedDescription.length === 0) {
    throw new RangeError('Transaction description must not be blank');
  }

  const originalAmount = createMoney(amountMinor, currency);

  if (originalAmount.amountMinor <= 0) {
    throw new RangeError('Original transaction amount must be positive');
  }

  const validatedCompetenceDate = parseCalendarDate(competenceDate);
  const validatedDueDate =
    dueDate === undefined || dueDate === null ? null : parseCalendarDate(dueDate);
  const validatedDueTimeZone = normalizeDueTimeZone(dueTimeZone, validatedDueDate);

  const draft = {
    type,
    description: trimmedDescription,
    originalAmount,
    competenceDate: validatedCompetenceDate,
    dueDate: validatedDueDate,
    dueTimeZone: validatedDueTimeZone,
  };
  if (categoryId !== undefined && categoryId !== null) {
    draft.categoryId = normalizeCategoryId(categoryId);
  }

  return Object.freeze(draft);
}

function normalizeDueTimeZone(dueTimeZone, dueDate) {
  if (dueTimeZone === undefined || dueTimeZone === null || dueTimeZone === '') {
    return null;
  }

  if (typeof dueTimeZone !== 'string') {
    throw new TypeError('Due time zone must be a string');
  }

  if (dueDate === null) {
    throw new RangeError('Due time zone requires a due date');
  }

  new Intl.DateTimeFormat('en-US', { timeZone: dueTimeZone });
  return dueTimeZone;
}

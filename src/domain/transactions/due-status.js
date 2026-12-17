import { compareCalendarDates } from '../dates/calendar-date.js';

export function getDueStatus({ dueDate, referenceDate, hasActivePendingBalance }) {
  if (typeof hasActivePendingBalance !== 'boolean') {
    throw new TypeError('Active pending balance flag must be a boolean');
  }

  if (!hasActivePendingBalance) {
    return 'not-applicable';
  }

  if (dueDate === undefined || dueDate === null) {
    return 'no-due-date';
  }

  const order = compareCalendarDates(dueDate, referenceDate);

  if (order < 0) {
    return 'overdue';
  }

  if (order > 0) {
    return 'upcoming';
  }

  return 'due-today';
}

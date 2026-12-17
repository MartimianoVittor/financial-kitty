import { describe, expect, test } from 'vitest';

import { createTransactionDraft } from '../../../../src/domain/transactions/transaction-draft.js';

describe('createTransactionDraft', () => {
  const expenseInput = {
    type: 'expense',
    description: '  Conta de luz  ',
    amountMinor: 15000,
    currency: 'BRL',
    competenceDate: '2026-12-17',
    dueDate: '2026-12-16',
    dueTimeZone: 'Europe/Lisbon',
  };

  test('creates an immutable expense draft from a preset description', () => {
    const draft = createTransactionDraft(expenseInput);

    expect(draft).toEqual({
      type: 'expense',
      description: 'Conta de luz',
      originalAmount: { amountMinor: 15000, currency: 'BRL', scale: 2 },
      competenceDate: '2026-12-17',
      dueDate: '2026-12-16',
      dueTimeZone: 'Europe/Lisbon',
    });
    expect(Object.isFrozen(draft)).toBe(true);
    expect(Object.isFrozen(draft.originalAmount)).toBe(true);
    expect(expenseInput.description).toBe('  Conta de luz  ');
  });

  test('creates an income draft with a custom description and no due date', () => {
    const draft = createTransactionDraft({
      type: 'income',
      description: 'Aula particular de quinta-feira',
      amountMinor: 1,
      currency: 'BRL',
      competenceDate: '2026-12-17',
    });

    expect(draft.description).toBe('Aula particular de quinta-feira');
    expect(draft.originalAmount.amountMinor).toBe(1);
    expect(draft.dueDate).toBeNull();
    expect(draft.dueTimeZone).toBeNull();
  });

  test('accepts a due date with an empty time zone field', () => {
    const draft = createTransactionDraft({ ...expenseInput, dueTimeZone: '' });

    expect(draft.dueDate).toBe('2026-12-16');
    expect(draft.dueTimeZone).toBeNull();
  });

  test('keeps one normalized category ID when the transaction is classified', () => {
    const categoryId = '123e4567-e89b-42d3-a456-426614174050';
    const draft = createTransactionDraft({ ...expenseInput, categoryId: categoryId.toUpperCase() });

    expect(draft.categoryId).toBe(categoryId);
  });

  test('keeps the existing shape when the category is missing or null', () => {
    const original = createTransactionDraft(expenseInput);

    expect(original).not.toHaveProperty('categoryId');
    expect(createTransactionDraft({ ...expenseInput, categoryId: null })).toEqual(original);
  });

  test.each([
    ['unsupported type', { type: 'transfer' }, RangeError],
    ['non-string type', { type: 3 }, TypeError],
    ['blank description', { description: '  ' }, RangeError],
    ['missing description', { description: undefined }, TypeError],
    ['zero amount', { amountMinor: 0 }, RangeError],
    ['negative amount', { amountMinor: -1 }, RangeError],
    ['fractional amount', { amountMinor: 1.5 }, RangeError],
    ['unsafe amount', { amountMinor: Number.MAX_SAFE_INTEGER + 1 }, RangeError],
    ['unsupported currency', { currency: 'USD' }, RangeError],
    ['missing competence date', { competenceDate: undefined }, TypeError],
    ['invalid competence date format', { competenceDate: '17/12/2026' }, SyntaxError],
    ['invalid competence calendar date', { competenceDate: '2026-02-29' }, RangeError],
    ['invalid due date', { dueDate: '2026-02-29' }, RangeError],
    ['due time zone without due date', { dueDate: null }, RangeError],
    ['unknown due time zone', { dueTimeZone: 'Invalid/Zone' }, RangeError],
    ['non-string due time zone', { dueTimeZone: 3 }, TypeError],
    ['multiple category IDs', { categoryId: ['invalid'] }, TypeError],
    ['invalid category ID', { categoryId: 'invalid-id' }, RangeError],
  ])('rejects %s', (_, changes, ErrorClass) => {
    expect(() => createTransactionDraft({ ...expenseInput, ...changes })).toThrow(ErrorClass);
  });
});

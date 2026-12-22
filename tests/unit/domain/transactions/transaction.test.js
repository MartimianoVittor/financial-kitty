import { describe, expect, test } from 'vitest';

import { createCategory } from '../../../../src/domain/categories/category.js';
import {
  createTransaction,
  previewTransactionReclassification,
  reclassifyTransaction,
} from '../../../../src/domain/transactions/transaction.js';

describe('createTransaction', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const input = {
    type: 'expense',
    description: '  Conta de luz  ',
    amountMinor: 15000,
    currency: 'BRL',
    competenceDate: '2026-12-17',
  };

  test('keeps the supplied UUID and validates the transaction details', () => {
    const transaction = createTransaction(id, input);

    expect(transaction).toEqual({
      id,
      type: 'expense',
      description: 'Conta de luz',
      originalAmount: { amountMinor: 15000, currency: 'BRL', scale: 2 },
      competenceDate: '2026-12-17',
      dueDate: null,
      dueTimeZone: null,
    });
    expect(Object.isFrozen(transaction)).toBe(true);
    expect(Object.isFrozen(transaction.originalAmount)).toBe(true);
  });

  test('normalizes an uppercase UUID to its lowercase representation', () => {
    expect(createTransaction(id.toUpperCase(), input).id).toBe(id);
  });

  test.each([
    [null, TypeError],
    [123, TypeError],
    ['invalid-id', RangeError],
    ['123e4567-e89b-12d3-a456-426614174000', RangeError],
    ['123e4567-e89b-42d3-7456-426614174000', RangeError],
  ])('rejects transaction ID %j', (invalidId, ErrorClass) => {
    expect(() => createTransaction(invalidId, input)).toThrow(ErrorClass);
  });

  test('rejects invalid transaction details even with a valid ID', () => {
    expect(() => createTransaction(id, { ...input, amountMinor: 0 })).toThrow(RangeError);
  });
});

describe('transaction reclassification', () => {
  const transaction = createTransaction('123e4567-e89b-42d3-a456-426614174010', {
    type: 'expense',
    description: 'Conta de luz',
    amountMinor: 15000,
    currency: 'BRL',
    competenceDate: '2026-12-17',
    dueDate: '2026-12-22',
    dueTimeZone: 'Europe/Lisbon',
  });
  const home = createCategory({
    id: '123e4567-e89b-42d3-a456-426614174011',
    name: 'Casa',
    compatibility: 'expense',
  });
  const utilities = createCategory(
    {
      id: '123e4567-e89b-42d3-a456-426614174012',
      name: 'Energia',
      compatibility: 'expense',
      parentId: home.id,
    },
    [home],
  );
  const income = createCategory({
    id: '123e4567-e89b-42d3-a456-426614174013',
    name: 'Receitas',
    compatibility: 'income',
  });
  const categories = [home, utilities, income];
  const selection = (record, hierarchy, categoryId) =>
    previewTransactionReclassification(record, hierarchy).destinations.find(
      (destination) => destination.categoryId === categoryId,
    );

  test('assigns a legacy unclassified record and removes only the category field', () => {
    const withCategory = reclassifyTransaction(
      transaction,
      selection(transaction, categories, utilities.id),
      categories,
    );
    expect(withCategory).toEqual({ ...transaction, categoryId: utilities.id });
    expect(Object.isFrozen(withCategory)).toBe(true);
    expect(withCategory.originalAmount).toBe(transaction.originalAmount);
    const cleared = reclassifyTransaction(
      withCategory,
      selection(withCategory, categories, null),
      categories,
    );
    expect(cleared).toEqual(transaction);
    expect(cleared).not.toHaveProperty('categoryId');
  });

  test('shows an archived current category and offers available compatible destinations', () => {
    const archived = { ...utilities, isDeleted: true };
    const current = { ...transaction, categoryId: archived.id };

    const preview = previewTransactionReclassification(current, [home, archived, income]);
    expect(preview.currentCategory).toEqual({
      categoryId: archived.id,
      path: 'Casa / Energia',
      state: 'trashed',
    });
    expect(preview.destinations.map(({ categoryId }) => categoryId)).toEqual([null, home.id]);
    const disabled = previewTransactionReclassification(current, [
      { ...home, isActive: false },
      utilities,
      income,
    ]);
    expect(disabled.currentCategory.state).toBe('unavailable');
    expect(disabled.destinations.map(({ categoryId }) => categoryId)).toEqual([null]);
  });

  test('rejects unchanged selections and forged incompatible or unavailable destinations', () => {
    const unchanged = selection(transaction, categories, null);
    const plan = selection(transaction, categories, utilities.id);
    expect(unchanged.confirmation).toBeNull();
    expect(() => reclassifyTransaction(transaction, unchanged, categories)).toThrow(
      'Transaction reclassification requires a change',
    );
    expect(() =>
      reclassifyTransaction(transaction, { ...plan, categoryId: income.id }, categories),
    ).toThrow('Category is unavailable for this transaction');
    expect(() =>
      reclassifyTransaction(transaction, plan, [{ ...home, isActive: false }, utilities, income]),
    ).toThrow('Category is unavailable for this transaction');
  });

  test('revalidates the transaction link and paths shown before saving', () => {
    const plan = selection(transaction, categories, utilities.id);
    expect(() =>
      reclassifyTransaction({ ...transaction, categoryId: home.id }, plan, categories),
    ).toThrow('Transaction reclassification changed since confirmation');
    expect(() =>
      reclassifyTransaction(transaction, plan, [{ ...home, name: 'Moradia' }, utilities, income]),
    ).toThrow('Transaction reclassification changed since confirmation');
    const classified = { ...transaction, categoryId: utilities.id };
    const clear = selection(classified, categories, null);
    expect(() =>
      reclassifyTransaction(classified, clear, [home, { ...utilities, name: 'Luz' }, income]),
    ).toThrow('Transaction reclassification changed since confirmation');
  });
});

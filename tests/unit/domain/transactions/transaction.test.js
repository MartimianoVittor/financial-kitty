import { describe, expect, test } from 'vitest';

import { createTransaction } from '../../../../src/domain/transactions/transaction.js';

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

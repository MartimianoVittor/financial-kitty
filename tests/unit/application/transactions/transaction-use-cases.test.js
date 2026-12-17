import { describe, expect, test, vi } from 'vitest';

import {
  listTransactions,
  registerTransaction,
} from '../../../../src/application/transactions/transaction-use-cases.js';

const input = {
  type: 'expense',
  description: 'Conta de luz',
  amountMinor: 15000,
  currency: 'BRL',
  competenceDate: '2026-12-17',
};

describe('registerTransaction', () => {
  test('returns the same transaction submitted when the insert completes', async () => {
    let confirmInsert;
    const insertDone = new Promise((resolve) => {
      confirmInsert = resolve;
    });
    const repository = { insert: vi.fn().mockReturnValue(insertDone) };

    let returned = false;
    const registration = registerTransaction(input, repository).then((transaction) => {
      returned = true;
      return transaction;
    });

    await Promise.resolve();
    expect(repository.insert).toHaveBeenCalledOnce();
    expect(returned).toBe(false);

    confirmInsert();
    const transaction = await registration;
    expect(transaction).toBe(repository.insert.mock.calls[0][0]);
    expect(transaction.description).toBe('Conta de luz');
    expect(transaction.originalAmount.amountMinor).toBe(15000);
  });

  test('rejects invalid data before inserting a transaction', async () => {
    const repository = { insert: vi.fn() };

    await expect(registerTransaction({ ...input, description: '  ' }, repository)).rejects.toThrow(
      RangeError,
    );
    expect(repository.insert).not.toHaveBeenCalled();
  });

  test('propagates the failure from the repository', async () => {
    const failure = new Error('Insert failed');
    const repository = { insert: vi.fn().mockRejectedValue(failure) };

    await expect(registerTransaction(input, repository)).rejects.toBe(failure);
    expect(repository.insert).toHaveBeenCalledOnce();
  });
});

describe('listTransactions', () => {
  test('returns an empty list from an empty repository', async () => {
    const repository = { list: vi.fn().mockResolvedValue([]) };

    await expect(listTransactions(repository)).resolves.toEqual([]);
    expect(repository.list).toHaveBeenCalledOnce();
  });

  test('orders by descending competence date and preserves the repository order on ties', async () => {
    const first = { description: 'Conta de luz', competenceDate: '2026-12-17' };
    const second = { description: 'Conta de água', competenceDate: '2027-01-01' };
    const third = { description: 'Internet', competenceDate: '2027-01-01' };
    const stored = [first, second, third];
    const repository = { list: vi.fn().mockResolvedValue(stored) };

    await expect(listTransactions(repository)).resolves.toEqual([second, third, first]);
    expect(stored).toEqual([first, second, third]);
  });

  test('propagates a read failure from the repository', async () => {
    const failure = new Error('Read failed');
    const repository = { list: vi.fn().mockRejectedValue(failure) };

    await expect(listTransactions(repository)).rejects.toBe(failure);
  });
});

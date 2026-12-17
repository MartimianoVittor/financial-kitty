import { describe, expect, test } from 'vitest';

import { createLocalTransaction } from '../../../../src/application/transactions/create-local-transaction.js';

describe('createLocalTransaction', () => {
  test('generates a distinct UUID v4 for each local creation', () => {
    const input = {
      type: 'income',
      description: 'Aula particular',
      amountMinor: 7500,
      currency: 'BRL',
      competenceDate: '2026-12-17',
    };

    const first = createLocalTransaction(input);
    const second = createLocalTransaction(input);
    const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

    expect(first.id).toMatch(uuidV4Pattern);
    expect(second.id).toMatch(uuidV4Pattern);
    expect(first.id).not.toBe(second.id);
    expect(first.description).toBe('Aula particular');
  });
});

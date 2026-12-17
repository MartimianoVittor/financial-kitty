import { describe, expect, test } from 'vitest';

import { getReferenceDate } from '../../../../src/domain/dates/reference-date.js';
import { getDueStatus } from '../../../../src/domain/transactions/due-status.js';

describe('getDueStatus', () => {
  const referenceDate = '2026-12-17';

  test.each([
    ['2026-12-16', true, 'overdue'],
    ['2026-12-17', true, 'due-today'],
    ['2026-12-18', true, 'upcoming'],
    [undefined, true, 'no-due-date'],
    [null, true, 'no-due-date'],
    ['2026-12-16', false, 'not-applicable'],
    [null, false, 'not-applicable'],
  ])(
    'derives %s with active pending balance %s as %s',
    (dueDate, hasActivePendingBalance, expected) => {
      expect(getDueStatus({ dueDate, referenceDate, hasActivePendingBalance })).toBe(expected);
    },
  );

  test('uses the local reference date for the due status', () => {
    const instant = new Date('2026-12-17T00:30:00Z');
    const profileTimeZone = 'America/Sao_Paulo';
    const obligation = { dueDate: '2026-12-17', hasActivePendingBalance: true };

    expect(
      getDueStatus({
        ...obligation,
        referenceDate: getReferenceDate(instant, profileTimeZone, 'Europe/Lisbon'),
      }),
    ).toBe('due-today');
    expect(
      getDueStatus({ ...obligation, referenceDate: getReferenceDate(instant, profileTimeZone) }),
    ).toBe('upcoming');
  });

  test('rejects an active pending balance flag of the wrong type', () => {
    expect(() =>
      getDueStatus({ dueDate: referenceDate, referenceDate, hasActivePendingBalance: 'false' }),
    ).toThrow(TypeError);
  });

  test.each([
    [123, TypeError],
    ['17/12/2026', SyntaxError],
    ['2026-02-29', RangeError],
  ])('rejects invalid date %j when comparing dates', (invalidDate, ErrorClass) => {
    expect(() =>
      getDueStatus({ dueDate: invalidDate, referenceDate, hasActivePendingBalance: true }),
    ).toThrow(ErrorClass);
    expect(() =>
      getDueStatus({
        dueDate: referenceDate,
        referenceDate: invalidDate,
        hasActivePendingBalance: true,
      }),
    ).toThrow(ErrorClass);
  });
});

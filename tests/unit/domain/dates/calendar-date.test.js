import { describe, expect, test } from 'vitest';

import {
  compareCalendarDates,
  isDateInPeriod,
  parseCalendarDate,
} from '../../../../src/domain/dates/calendar-date.js';

describe('parseCalendarDate', () => {
  test.each(['0001-01-01', '0099-12-31', '2000-02-29', '2024-02-29', '2026-12-15', '9999-12-31'])(
    'preserves valid calendar date %s',
    (dateText) => {
      expect(parseCalendarDate(dateText)).toBe(dateText);
    },
  );

  test.each([
    '0000-01-01',
    '1900-02-29',
    '2026-02-29',
    '2026-04-31',
    '2026-01-00',
    '2026-01-32',
    '2026-00-01',
    '2026-13-01',
  ])('rejects calendar date out of range %s', (dateText) => {
    expect(() => parseCalendarDate(dateText)).toThrow(RangeError);
  });

  test.each([
    '',
    '15/12/2026',
    '2026-2-09',
    '2026-12-5',
    '10000-01-01',
    '2026-12-15T01:00:00Z',
    ' 2026-12-15',
    '2026-12-15\n',
  ])('rejects invalid calendar date syntax %j', (dateText) => {
    expect(() => parseCalendarDate(dateText)).toThrow(SyntaxError);
  });

  test.each([null, undefined, 20261215, new Date('2026-12-15T01:00:00Z')])(
    'rejects non-string calendar date %j',
    (dateText) => {
      expect(() => parseCalendarDate(dateText)).toThrow(TypeError);
    },
  );
});

describe('compareCalendarDates', () => {
  test.each([
    ['2026-12-14', '2026-12-15', -1],
    ['2026-12-15', '2026-12-14', 1],
    ['2026-12-15', '2026-12-15', 0],
    ['2024-02-29', '2024-03-01', -1],
    ['2025-12-31', '2026-01-01', -1],
    ['9999-12-31', '0001-01-01', 1],
  ])('compares %s with %s and returns %s', (first, second, expected) => {
    expect(compareCalendarDates(first, second)).toBe(expected);
  });

  test.each([
    [null, TypeError],
    ['15/12/2026', SyntaxError],
    ['2026-02-29', RangeError],
  ])('rejects invalid calendar date %j in either position', (invalidDate, ErrorClass) => {
    const validDate = '2026-12-15';

    expect(() => compareCalendarDates(invalidDate, validDate)).toThrow(ErrorClass);
    expect(() => compareCalendarDates(validDate, invalidDate)).toThrow(ErrorClass);
    expect(() => compareCalendarDates(invalidDate, invalidDate)).toThrow(ErrorClass);
  });
});

describe('isDateInPeriod', () => {
  test.each([
    ['2026-11-30', false],
    ['2026-12-01', true],
    ['2026-12-15', true],
    ['2026-12-31', true],
    ['2027-01-01', false],
    ['2027-01-02', false],
  ])('checks whether %s belongs to the period and returns %s', (date, expected) => {
    expect(isDateInPeriod(date, '2026-12-01', '2027-01-01')).toBe(expected);
  });

  test('assigns a shared boundary only to the next period', () => {
    const boundary = '2027-01-01';

    expect(isDateInPeriod(boundary, '2026-12-01', boundary)).toBe(false);
    expect(isDateInPeriod(boundary, boundary, '2027-02-01')).toBe(true);
  });

  test('returns false for an empty period', () => {
    expect(isDateInPeriod('2026-12-15', '2026-12-15', '2026-12-15')).toBe(false);
  });

  test('rejects a period with reversed bounds', () => {
    expect(() => isDateInPeriod('2026-12-15', '2027-01-01', '2026-12-01')).toThrow(RangeError);
  });

  test.each([
    [null, TypeError],
    ['15/12/2026', SyntaxError],
    ['2026-02-29', RangeError],
  ])('rejects invalid calendar date %j in any position', (invalidDate, ErrorClass) => {
    const date = '2026-12-15';
    const start = '2026-12-01';
    const end = '2027-01-01';

    expect(() => isDateInPeriod(invalidDate, start, end)).toThrow(ErrorClass);
    expect(() => isDateInPeriod(date, invalidDate, end)).toThrow(ErrorClass);
    expect(() => isDateInPeriod(date, start, invalidDate)).toThrow(ErrorClass);
  });
});

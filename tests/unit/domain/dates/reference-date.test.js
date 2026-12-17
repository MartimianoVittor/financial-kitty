import { describe, expect, test } from 'vitest';

import { getReferenceDate } from '../../../../src/domain/dates/reference-date.js';

describe('getReferenceDate', () => {
  const referenceInstant = new Date('2026-12-17T00:30:00Z');
  const profileTimeZone = 'America/Sao_Paulo';

  test.each([
    ['Europe/Lisbon', '2026-12-17'],
    [undefined, '2026-12-16'],
    [null, '2026-12-16'],
    ['', '2026-12-16'],
  ])('resolves due time zone %j to %s', (dueTimeZone, expected) => {
    expect(getReferenceDate(referenceInstant, profileTimeZone, dueTimeZone)).toBe(expected);
  });

  test('uses the time zone offset in effect at the supplied instant', () => {
    const summerInstant = new Date('2026-06-17T23:30:00Z');

    expect(getReferenceDate(summerInstant, profileTimeZone, 'Europe/Lisbon')).toBe('2026-06-18');
  });

  test('returns a four-digit year within the calendar range', () => {
    const earlyInstant = new Date('0001-01-01T12:00:00Z');

    expect(getReferenceDate(earlyInstant, 'UTC')).toBe('0001-01-01');
  });

  test.each([null, '2026-12-17T00:30:00Z'])('rejects a non-Date instant %j', (instant) => {
    expect(() => getReferenceDate(instant, profileTimeZone)).toThrow(TypeError);
  });

  test('rejects an invalid Date', () => {
    expect(() => getReferenceDate(new Date(NaN), profileTimeZone)).toThrow(RangeError);
  });

  test.each(['0000-01-01T12:00:00Z', '+010000-01-01T12:00:00Z'])(
    'rejects a local date outside the calendar range %s',
    (instantText) => {
      expect(() => getReferenceDate(new Date(instantText), 'UTC')).toThrow(RangeError);
    },
  );

  test.each([
    [123, TypeError],
    ['Invalid/Zone', RangeError],
  ])('rejects invalid time zone %j', (invalidTimeZone, ErrorClass) => {
    expect(() => getReferenceDate(referenceInstant, invalidTimeZone)).toThrow(ErrorClass);
    expect(() => getReferenceDate(referenceInstant, profileTimeZone, invalidTimeZone)).toThrow(
      ErrorClass,
    );
  });
});

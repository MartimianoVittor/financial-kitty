import { parseCalendarDate } from './calendar-date.js';

export function getReferenceDate(instant, profileTimeZone, dueTimeZone) {
  if (!(instant instanceof Date)) {
    throw new TypeError('Reference instant must be a Date');
  }

  const timestamp = instant.getTime();

  if (Number.isNaN(timestamp)) {
    throw new RangeError('Reference instant must be valid');
  }

  const timeZone = dueTimeZone === '' ? profileTimeZone : (dueTimeZone ?? profileTimeZone);

  if (typeof timeZone !== 'string') {
    throw new TypeError('Reference time zone must be a string');
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    era: 'short',
    timeZone,
  });
  const parts = formatter.formatToParts(timestamp);
  const { year, month, day, era } = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  if (era !== 'AD' || year.length > 4) {
    throw new RangeError('Reference year must be between 0001 and 9999');
  }

  return parseCalendarDate(`${year.padStart(4, '0')}-${month}-${day}`);
}

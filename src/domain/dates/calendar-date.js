const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function parseCalendarDate(dateText) {
  if (typeof dateText !== 'string') {
    throw new TypeError('Calendar date must be a string');
  }

  const match = CALENDAR_DATE_PATTERN.exec(dateText);

  if (!match) {
    throw new SyntaxError('Calendar date must use YYYY-MM-DD format');
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  if (year === 0) {
    throw new RangeError('Calendar year must be between 0001 and 9999');
  }

  if (month < 1 || month > 12) {
    throw new RangeError('Calendar month must be between 01 and 12');
  }

  const daysInMonth = month === 2 && isLeapYear(year) ? 29 : DAYS_PER_MONTH[month - 1];

  if (day < 1 || day > daysInMonth) {
    throw new RangeError('Calendar day is out of range for the month');
  }

  return dateText;
}

export function compareCalendarDates(first, second) {
  const firstDate = parseCalendarDate(first);
  const secondDate = parseCalendarDate(second);

  if (firstDate < secondDate) {
    return -1;
  }

  if (firstDate > secondDate) {
    return 1;
  }

  return 0;
}

export function isDateInPeriod(date, start, end) {
  const calendarDate = parseCalendarDate(date);
  const startDate = parseCalendarDate(start);
  const endDate = parseCalendarDate(end);

  if (startDate > endDate) {
    throw new RangeError('Period start must be on or before the end');
  }

  return startDate <= calendarDate && calendarDate < endDate;
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

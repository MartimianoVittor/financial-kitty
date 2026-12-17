const CURRENCY_SCALES = Object.freeze({
  BRL: 2,
});

const CANONICAL_DECIMAL_PATTERN = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?$/;

export function createMoney(amountMinor, currency) {
  validateAmountMinor(amountMinor);
  const scale = getCurrencyScale(currency);
  const normalizedAmountMinor = amountMinor === 0 ? 0 : amountMinor;

  return Object.freeze({
    amountMinor: normalizedAmountMinor,
    currency,
    scale,
  });
}

export function equalMoney(first, second) {
  const firstMoney = readMoney(first);
  const secondMoney = readMoney(second);

  return (
    firstMoney.amountMinor === secondMoney.amountMinor &&
    firstMoney.currency === secondMoney.currency
  );
}

export function addMoney(first, second) {
  const firstMoney = readMoney(first);
  const secondMoney = readMoney(second);
  validateMatchingCurrencies(firstMoney.currency, secondMoney.currency);

  return createMoney(firstMoney.amountMinor + secondMoney.amountMinor, firstMoney.currency);
}

export function subtractMoney(first, second) {
  const firstMoney = readMoney(first);
  const secondMoney = readMoney(second);
  validateMatchingCurrencies(firstMoney.currency, secondMoney.currency);

  return createMoney(firstMoney.amountMinor - secondMoney.amountMinor, firstMoney.currency);
}

export function parseMoney(decimalText, currency) {
  if (typeof decimalText !== 'string') {
    throw new TypeError('Monetary input must be a string');
  }

  const scale = getCurrencyScale(currency);
  const match = CANONICAL_DECIMAL_PATTERN.exec(decimalText);

  if (!match) {
    throw new SyntaxError('Monetary input must be a canonical decimal');
  }

  const [, sign, wholeDigits, fractionDigits = ''] = match;

  if (fractionDigits.length > scale) {
    throw new RangeError(`Monetary input exceeds the scale for currency: ${currency}`);
  }

  const amountMinorText = `${sign}${wholeDigits}${fractionDigits.padEnd(scale, '0')}`;
  return createMoney(Number(amountMinorText), currency);
}

export function roundHalfEven(numerator, denominator) {
  const exactNumerator = toRationalInteger(numerator);
  const exactDenominator = toRationalInteger(denominator);

  if (exactDenominator <= 0n) {
    throw new RangeError('Denominator must be positive');
  }

  const isNegative = exactNumerator < 0n;
  const magnitude = isNegative ? -exactNumerator : exactNumerator;
  const quotient = magnitude / exactDenominator;
  const twiceRemainder = 2n * (magnitude % exactDenominator);
  const shouldRoundUp =
    twiceRemainder > exactDenominator ||
    (twiceRemainder === exactDenominator && quotient % 2n !== 0n);

  const roundedMagnitude = shouldRoundUp ? quotient + 1n : quotient;
  const result = Number(isNegative ? -roundedMagnitude : roundedMagnitude);
  validateAmountMinor(result);

  return result;
}

function toRationalInteger(value) {
  if (typeof value === 'bigint') {
    return value;
  }

  if (typeof value !== 'number') {
    throw new TypeError('Rational term must be a number or a bigint');
  }

  if (!Number.isSafeInteger(value)) {
    throw new RangeError('Numeric rational term must be a safe integer');
  }

  return BigInt(value);
}

function validateMatchingCurrencies(firstCurrency, secondCurrency) {
  if (firstCurrency !== secondCurrency) {
    throw new RangeError('Monetary currencies must match');
  }
}

function validateAmountMinor(amountMinor) {
  if (typeof amountMinor !== 'number') {
    throw new TypeError('Monetary amount must be a number');
  }

  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError('Monetary amount must be a safe integer');
  }
}

function getCurrencyScale(currency) {
  if (typeof currency !== 'string') {
    throw new TypeError('Currency must be a string');
  }

  if (!Object.hasOwn(CURRENCY_SCALES, currency)) {
    throw new RangeError(`Unsupported currency: ${currency}`);
  }

  return CURRENCY_SCALES[currency];
}

function readMoney(money) {
  if (typeof money !== 'object' || money === null) {
    throw new TypeError('Monetary value must be an object');
  }

  const { amountMinor, currency, scale } = money;
  validateAmountMinor(amountMinor);
  const expectedScale = getCurrencyScale(currency);

  if (typeof scale !== 'number') {
    throw new TypeError('Monetary scale must be a number');
  }

  if (scale !== expectedScale) {
    throw new RangeError(`Invalid scale for currency: ${currency}`);
  }

  return { amountMinor, currency };
}

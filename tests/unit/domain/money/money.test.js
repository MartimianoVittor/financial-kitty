import { describe, expect, test } from 'vitest';

import {
  addMoney,
  createMoney,
  equalMoney,
  parseMoney,
  roundHalfEven,
  subtractMoney,
} from '../../../../src/domain/money/money.js';

describe('createMoney', () => {
  test('creates a valid monetary value in BRL', () => {
    const amountMinor = 14999;
    const currency = 'BRL';

    const money = createMoney(amountMinor, currency);

    expect(money).toEqual({
      amountMinor: 14999,
      currency: 'BRL',
      scale: 2,
    });
  });

  test('accepts a zero monetary value', () => {
    const amountMinor = 0;
    const currency = 'BRL';

    const money = createMoney(amountMinor, currency);

    expect(money).toEqual({
      amountMinor: 0,
      currency: 'BRL',
      scale: 2,
    });
  });

  test('normalizes negative zero to positive zero', () => {
    const money = createMoney(-0, 'BRL');

    expect(money.amountMinor).toBe(0);
  });

  test('accepts a negative monetary value', () => {
    const amountMinor = -100;
    const currency = 'BRL';

    const money = createMoney(amountMinor, currency);

    expect(money).toEqual({
      amountMinor: -100,
      currency: 'BRL',
      scale: 2,
    });
  });

  test.each([
    ['string', '1500'],
    ['boolean', true],
    ['null', null],
    ['undefined', undefined],
    ['object', {}],
    ['empty array', []],
    ['bigint', 1500n],
  ])('rejects an invalid amountMinor value: %s', (_, amountMinor) => {
    expect(() => createMoney(amountMinor, 'BRL')).toThrow(TypeError);
  });

  test.each([
    ['fractional number', 10.5],
    ['NaN', NaN],
    ['positive infinity', Infinity],
    ['negative infinity', -Infinity],
  ])('rejects an invalid amountMinor value: %s', (_, amountMinor) => {
    expect(() => createMoney(amountMinor, 'BRL')).toThrow(RangeError);
  });

  test.each([
    ['number', 1500],
    ['boolean', true],
    ['null', null],
    ['undefined', undefined],
    ['object', {}],
    ['empty array', []],
  ])('rejects an invalid currency type: %s', (_, currency) => {
    expect(() => createMoney(1500, currency)).toThrow(TypeError);
  });

  test.each([
    ['maximum safe integer', Number.MAX_SAFE_INTEGER],
    ['minimum safe integer', Number.MIN_SAFE_INTEGER],
  ])('accepts a valid amountMinor value: %s', (_, amountMinor) => {
    const money = createMoney(amountMinor, 'BRL');

    expect(money).toEqual({
      amountMinor,
      currency: 'BRL',
      scale: 2,
    });
  });

  test.each([
    ['above maximum safe integer', Number.MAX_SAFE_INTEGER + 1],
    ['below minimum safe integer', Number.MIN_SAFE_INTEGER - 1],
  ])('rejects an invalid amountMinor value: %s', (_, amountMinor) => {
    expect(() => createMoney(amountMinor, 'BRL')).toThrow(RangeError);
  });

  test.each([
    ['unsupported USD currency', 'USD'],
    ['unsupported EUR currency', 'EUR'],
    ['empty string currency', ''],
    ['invalid string currency', 'INVALID'],
    ['inherited toString property', 'toString'],
    ['inherited constructor property', 'constructor'],
    ['inherited prototype property', '__proto__'],
  ])('rejects an invalid currency value: %s', (_, currency) => {
    expect(() => createMoney(1500, currency)).toThrow(RangeError);
  });

  test('creates an immutable monetary value', () => {
    const money = createMoney(1500, 'BRL');

    expect(Object.isFrozen(money)).toBe(true);
  });

  test('prevents modification of monetary properties', () => {
    const money = createMoney(1500, 'BRL');

    expect(() => {
      money.amountMinor = 3000;
    }).toThrow(TypeError);

    expect(money.amountMinor).toBe(1500);
  });

  test('prevents addition of new properties to monetary value', () => {
    const money = createMoney(1500, 'BRL');

    expect(() => {
      money.description = 'Invalid property';
    }).toThrow(TypeError);

    expect(Object.hasOwn(money, 'description')).toBe(false);
  });

  test('prevents deletion of properties from monetary value', () => {
    const money = createMoney(1500, 'BRL');

    expect(() => {
      delete money.currency;
    }).toThrow(TypeError);

    expect(money.currency).toBe('BRL');
  });
});

describe('equalMoney', () => {
  const validMoney = createMoney(1500, 'BRL');

  test.each([
    [1500, 1500, true],
    [1500, 1501, false],
    [-1500, 1500, false],
    [-0, 0, true],
  ])('compares %s and %s BRL minor units', (firstAmount, secondAmount, expected) => {
    const first = createMoney(firstAmount, 'BRL');
    const second = createMoney(secondAmount, 'BRL');

    expect(equalMoney(first, second)).toBe(expected);
  });

  test('accepts a reconstructed monetary object', () => {
    const restored = { amountMinor: 1500, currency: 'BRL', scale: 2 };

    expect(equalMoney(restored, validMoney)).toBe(true);
    expect(restored).toEqual({ amountMinor: 1500, currency: 'BRL', scale: 2 });
    expect(Object.isFrozen(restored)).toBe(false);
  });

  test.each([
    ['null operand', null, TypeError],
    ['non-object operand', 1500, TypeError],
    ['invalid amount type', { ...validMoney, amountMinor: '1500' }, TypeError],
    ['unsafe amount', { ...validMoney, amountMinor: Number.MAX_SAFE_INTEGER + 1 }, RangeError],
    ['invalid currency type', { ...validMoney, currency: 1500 }, TypeError],
    ['unsupported currency', { ...validMoney, currency: 'USD' }, RangeError],
    ['missing scale', { amountMinor: 1500, currency: 'BRL' }, TypeError],
    ['invalid scale type', { ...validMoney, scale: '2' }, TypeError],
    ['incorrect BRL scale', { ...validMoney, scale: 3 }, RangeError],
  ])('rejects %s in either position', (_, invalidMoney, ErrorClass) => {
    expect(() => equalMoney(invalidMoney, validMoney)).toThrow(ErrorClass);
    expect(() => equalMoney(validMoney, invalidMoney)).toThrow(ErrorClass);
  });
});

describe('addMoney', () => {
  test.each([
    [10, 20, 30],
    [1500, -500, 1000],
    [-500, -1000, -1500],
    [1500, -1500, 0],
    [0, 0, 0],
    [Number.MAX_SAFE_INTEGER - 1, 1, Number.MAX_SAFE_INTEGER],
    [Number.MIN_SAFE_INTEGER + 1, -1, Number.MIN_SAFE_INTEGER],
  ])('adds %s and %s BRL minor units', (firstAmount, secondAmount, expected) => {
    const first = createMoney(firstAmount, 'BRL');
    const second = createMoney(secondAmount, 'BRL');

    expect(addMoney(first, second)).toEqual({ amountMinor: expected, currency: 'BRL', scale: 2 });
  });

  test('returns a new immutable value and preserves both operands', () => {
    const first = { amountMinor: 1500, currency: 'BRL', scale: 2 };
    const second = { amountMinor: 0, currency: 'BRL', scale: 2 };

    const result = addMoney(first, second);

    expect(result).toEqual(first);
    expect(result).not.toBe(first);
    expect(result).not.toBe(second);
    expect(Object.isFrozen(result)).toBe(true);
    expect(first).toEqual({ amountMinor: 1500, currency: 'BRL', scale: 2 });
    expect(second).toEqual({ amountMinor: 0, currency: 'BRL', scale: 2 });
  });

  test('normalizes a negative zero result', () => {
    const negativeZero = { amountMinor: -0, currency: 'BRL', scale: 2 };

    expect(addMoney(negativeZero, negativeZero).amountMinor).toBe(0);
  });

  test.each([
    [Number.MAX_SAFE_INTEGER, 1],
    [Number.MIN_SAFE_INTEGER, -1],
  ])('rejects an unsafe result when adding %s and %s', (firstAmount, secondAmount) => {
    const first = createMoney(firstAmount, 'BRL');
    const second = createMoney(secondAmount, 'BRL');

    expect(() => addMoney(first, second)).toThrow(RangeError);
  });

  test.each([
    ['null operand', null, TypeError],
    [
      'unsafe amount',
      { amountMinor: Number.MAX_SAFE_INTEGER + 1, currency: 'BRL', scale: 2 },
      RangeError,
    ],
    ['unsupported currency', { amountMinor: 1500, currency: 'USD', scale: 2 }, RangeError],
  ])('rejects %s in either position', (_, invalidMoney, ErrorClass) => {
    const validMoney = createMoney(-1, 'BRL');

    expect(() => addMoney(invalidMoney, validMoney)).toThrow(ErrorClass);
    expect(() => addMoney(validMoney, invalidMoney)).toThrow(ErrorClass);
  });
});

describe('subtractMoney', () => {
  test.each([
    [20, 10, 10],
    [10, 20, -10],
    [1500, -500, 2000],
    [-1500, -500, -1000],
    [-1500, 500, -2000],
    [1500, 1500, 0],
    [Number.MAX_SAFE_INTEGER - 1, -1, Number.MAX_SAFE_INTEGER],
    [Number.MIN_SAFE_INTEGER + 1, 1, Number.MIN_SAFE_INTEGER],
  ])('subtracts %s minus %s in BRL minor units', (firstAmount, secondAmount, expected) => {
    const first = createMoney(firstAmount, 'BRL');
    const second = createMoney(secondAmount, 'BRL');

    expect(subtractMoney(first, second)).toEqual({
      amountMinor: expected,
      currency: 'BRL',
      scale: 2,
    });
  });

  test('returns a new immutable value and preserves both operands', () => {
    const first = { amountMinor: 1500, currency: 'BRL', scale: 2 };
    const second = { amountMinor: 0, currency: 'BRL', scale: 2 };

    const result = subtractMoney(first, second);

    expect(result).toEqual(first);
    expect(result).not.toBe(first);
    expect(result).not.toBe(second);
    expect(Object.isFrozen(result)).toBe(true);
    expect(first).toEqual({ amountMinor: 1500, currency: 'BRL', scale: 2 });
    expect(second).toEqual({ amountMinor: 0, currency: 'BRL', scale: 2 });
  });

  test('normalizes a negative zero result', () => {
    const negativeZero = { amountMinor: -0, currency: 'BRL', scale: 2 };
    const positiveZero = createMoney(0, 'BRL');

    expect(subtractMoney(negativeZero, positiveZero).amountMinor).toBe(0);
  });

  test.each([
    [Number.MAX_SAFE_INTEGER, -1],
    [Number.MIN_SAFE_INTEGER, 1],
  ])('rejects an unsafe result for %s minus %s', (firstAmount, secondAmount) => {
    const first = createMoney(firstAmount, 'BRL');
    const second = createMoney(secondAmount, 'BRL');

    expect(() => subtractMoney(first, second)).toThrow(RangeError);
  });

  test.each([
    ['null operand', null, TypeError],
    [
      'unsafe amount',
      { amountMinor: Number.MAX_SAFE_INTEGER + 1, currency: 'BRL', scale: 2 },
      RangeError,
    ],
    ['unsupported currency', { amountMinor: 1500, currency: 'USD', scale: 2 }, RangeError],
  ])('rejects %s in either position', (_, invalidMoney, ErrorClass) => {
    const validMoney = createMoney(1, 'BRL');

    expect(() => subtractMoney(invalidMoney, validMoney)).toThrow(ErrorClass);
    expect(() => subtractMoney(validMoney, invalidMoney)).toThrow(ErrorClass);
  });
});

describe('parseMoney', () => {
  test.each([
    ['150', 15000],
    ['150.5', 15050],
    ['0.01', 1],
    ['0', 0],
    ['-10.50', -1050],
    ['0.29', 29],
    ['90071992547409.91', Number.MAX_SAFE_INTEGER],
    ['-90071992547409.91', Number.MIN_SAFE_INTEGER],
  ])('parses %s BRL as %s minor units', (decimalText, expected) => {
    const result = parseMoney(decimalText, 'BRL');

    expect(result).toEqual({ amountMinor: expected, currency: 'BRL', scale: 2 });
    expect(Object.isFrozen(result)).toBe(true);
  });

  test.each(['-0', '-0.00'])('normalizes %s to positive zero', (decimalText) => {
    expect(parseMoney(decimalText, 'BRL').amountMinor).toBe(0);
  });

  test.each([
    '+10',
    '01',
    '00.01',
    ' 10',
    '10 ',
    '10\n',
    '.5',
    '1.',
    '150,50',
    '1,000.00',
    '1e3',
    'R$ 150',
    '',
    'NaN',
  ])('rejects invalid decimal syntax %j', (decimalText) => {
    expect(() => parseMoney(decimalText, 'BRL')).toThrow(SyntaxError);
  });

  test.each(['10.999', '1.000'])('rejects excess precision in %s', (decimalText) => {
    expect(() => parseMoney(decimalText, 'BRL')).toThrow(RangeError);
  });

  test.each(['90071992547409.92', '-90071992547409.92'])(
    'rejects unsafe value %s',
    (decimalText) => {
      expect(() => parseMoney(decimalText, 'BRL')).toThrow(RangeError);
    },
  );

  test.each([150, null, undefined])('rejects non-string amount %j', (decimalText) => {
    expect(() => parseMoney(decimalText, 'BRL')).toThrow(TypeError);
  });

  test.each([
    [150, TypeError],
    ['USD', RangeError],
  ])('rejects invalid currency %j', (currency, ErrorClass) => {
    expect(() => parseMoney('150', currency)).toThrow(ErrorClass);
  });
});

describe('roundHalfEven', () => {
  test.each([
    [12, 3, 4],
    [7, 5, 1],
    [8, 5, 2],
    [-7, 5, -1],
    [-8, 5, -2],
    [5, 2, 2],
    [7, 2, 4],
    [-5, 2, -2],
    [-7, 2, -4],
    [-1, 2, 0],
    [-0, 2, 0],
    [5n, 2, 2],
    [7, 2n, 4],
    [18_014_398_509_481_982n, 2n, Number.MAX_SAFE_INTEGER],
    [-18_014_398_509_481_982n, 2n, Number.MIN_SAFE_INTEGER],
  ])('rounds %s divided by %s to %s', (numerator, denominator, expected) => {
    expect(roundHalfEven(numerator, denominator)).toBe(expected);
  });

  test('distinguishes a large rational just past a tie', () => {
    const denominator = 10n ** 30n;
    const numerator = (5n * denominator) / 2n + 1n;

    expect(roundHalfEven(numerator, denominator)).toBe(3);
    expect(roundHalfEven(-numerator, denominator)).toBe(-3);
  });

  test.each(['5', null, undefined])('rejects invalid rational term type %j', (value) => {
    expect(() => roundHalfEven(value, 2)).toThrow(TypeError);
    expect(() => roundHalfEven(5, value)).toThrow(TypeError);
  });

  test.each([2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects unsafe Number term %s',
    (value) => {
      expect(() => roundHalfEven(value, 2)).toThrow(RangeError);
      expect(() => roundHalfEven(5, value)).toThrow(RangeError);
    },
  );

  test.each([0, -2, 0n, -2n])('rejects non-positive denominator %s', (denominator) => {
    expect(() => roundHalfEven(5, denominator)).toThrow(RangeError);
  });

  test.each([18_014_398_509_481_983n, -18_014_398_509_481_983n])(
    'rejects unsafe rounded result for %s divided by 2',
    (numerator) => {
      expect(() => roundHalfEven(numerator, 2n)).toThrow(RangeError);
    },
  );
});

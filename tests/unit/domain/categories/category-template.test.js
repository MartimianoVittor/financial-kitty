import { describe, expect, test } from 'vitest';

import {
  BASIC_CATEGORY_TEMPLATE,
  createInitialCategories,
} from '../../../../src/domain/categories/category-template.js';

const ids = [
  '123e4567-e89b-42d3-a456-426614174091',
  '123e4567-e89b-42d3-a456-426614174092',
  '123e4567-e89b-42d3-a456-426614174093',
  '123e4567-e89b-42d3-a456-426614174094',
];
const inputs = BASIC_CATEGORY_TEMPLATE.map((category, index) => ({ ...category, id: ids[index] }));

describe('createInitialCategories', () => {
  test('creates the approved basic template as editable root categories with distinct IDs', () => {
    const categories = createInitialCategories(inputs, []);
    expect(categories.map(({ name, compatibility }) => [name, compatibility])).toEqual([
      ['Moradia', 'expense'],
      ['Alimentação', 'expense'],
      ['Transporte', 'expense'],
      ['Receitas', 'income'],
    ]);
    expect(categories.map(({ id }) => id)).toEqual(ids);
    expect(categories.every(({ parentId, isActive }) => parentId === null && isActive)).toBe(true);
    expect(categories.every(Object.isFrozen)).toBe(true);
  });

  test.each([false, true])(
    'requires an empty store when an existing category has isDeleted=%s',
    (isDeleted) => {
      expect(() => createInitialCategories(inputs, [{ ...inputs[0], isDeleted }])).toThrow(
        'Category store is not empty',
      );
    },
  );

  test('validates equivalent names within the same batch', () => {
    const duplicate = { ...inputs[1], name: ' MORADIA ' };
    expect(() => createInitialCategories([inputs[0], duplicate], [])).toThrow(
      'Category name already exists under the same parent',
    );
  });
});

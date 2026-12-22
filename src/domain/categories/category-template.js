import { createCategory } from './category.js';

export const BASIC_CATEGORY_TEMPLATE = Object.freeze([
  Object.freeze({ name: 'Moradia', compatibility: 'expense' }),
  Object.freeze({ name: 'Alimentação', compatibility: 'expense' }),
  Object.freeze({ name: 'Transporte', compatibility: 'expense' }),
  Object.freeze({ name: 'Receitas', compatibility: 'income' }),
]);

export class CategoryTemplateUnavailableError extends RangeError {}

export function createInitialCategories(inputs, existingCategories) {
  if (!Array.isArray(inputs) || !Array.isArray(existingCategories)) {
    throw new TypeError('Category collections must be arrays');
  }
  if (existingCategories.length > 0) {
    throw new CategoryTemplateUnavailableError('Category store is not empty');
  }

  const created = [];
  for (const input of inputs) {
    created.push(createCategory(input, created));
  }
  return created;
}

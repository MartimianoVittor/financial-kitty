import { describe, expect, test } from 'vitest';

import {
  createCategory,
  isCategoryAvailable,
  moveCategory,
  renameCategory,
  setCategoryActive,
} from '../../../../src/domain/categories/category.js';

describe('createCategory', () => {
  const categoryId = '123e4567-e89b-42d3-a456-426614174001';
  const otherCategoryId = '123e4567-e89b-42d3-a456-426614174002';
  const parentId = '123e4567-e89b-42d3-a456-426614174003';
  const otherParentId = '123e4567-e89b-42d3-a456-426614174004';
  const input = { id: categoryId, name: 'Energia', compatibility: 'expense' };

  test('creates an immutable root category with a normalized ID and name', () => {
    const category = createCategory({
      ...input,
      id: categoryId.toUpperCase(),
      name: '  Energia   Elétrica  ',
    });

    expect(category).toEqual({
      id: categoryId,
      name: 'Energia Elétrica',
      parentId: null,
      compatibility: 'expense',
      isActive: true,
    });
    expect(Object.isFrozen(category)).toBe(true);
  });

  test('rejects the same root name with different case and whitespace', () => {
    const root = createCategory({ ...input, name: 'Serviços da Casa' });

    expect(() =>
      createCategory(
        { ...input, id: otherCategoryId, name: '  SERVIÇOS   DA CASA ', compatibility: 'both' },
        [root],
      ),
    ).toThrow(RangeError);
  });

  test('rejects canonically equivalent names under the same parent', () => {
    const parent = createCategory({ id: parentId, name: 'Despesas', compatibility: 'expense' });
    const child = createCategory({ ...input, parentId, name: 'Saúde' }, [parent]);

    expect(() =>
      createCategory({ ...input, id: otherCategoryId, parentId, name: 'Sau\u0301de' }, [
        parent,
        child,
      ]),
    ).toThrow(RangeError);
  });

  test('keeps accented and unaccented names distinct', () => {
    const category = createCategory({ ...input, name: 'Saúde' });

    expect(createCategory({ ...input, id: otherCategoryId, name: 'Saude' }, [category]).name).toBe(
      'Saude',
    );
  });

  test('allows the same name under different parents and at the root', () => {
    const firstParent = createCategory({ id: parentId, name: 'Moradia', compatibility: 'expense' });
    const secondParent = createCategory({
      id: otherParentId,
      name: 'Trabalho',
      compatibility: 'expense',
    });
    const firstChild = createCategory({ ...input, parentId }, [firstParent]);
    const secondChild = createCategory({ ...input, id: otherCategoryId, parentId: otherParentId }, [
      firstParent,
      secondParent,
      firstChild,
    ]);
    const root = createCategory({ ...input, id: '123e4567-e89b-42d3-a456-426614174005' }, [
      firstParent,
      secondParent,
      firstChild,
      secondChild,
    ]);

    expect(secondChild.parentId).toBe(otherParentId);
    expect(secondChild.name).toBe(firstChild.name);
    expect(root.parentId).toBeNull();
    expect(root.name).toBe(firstChild.name);
  });

  test('rejects reusing a category ID even with a different name', () => {
    const category = createCategory(input);

    expect(() =>
      createCategory({ ...input, id: categoryId.toUpperCase(), name: 'Água' }, [category]),
    ).toThrow(RangeError);
  });

  test('rejects a missing parent', () => {
    expect(() => createCategory({ ...input, parentId })).toThrow('Parent category does not exist');
  });

  test('rejects a category pointing to itself after UUID normalization', () => {
    expect(() => createCategory({ ...input, parentId: categoryId.toUpperCase() })).toThrow(
      'Category cannot be its own parent',
    );
  });

  test.each([
    ['expense', 'income'],
    ['expense', 'both'],
    ['income', 'expense'],
    ['income', 'both'],
  ])('rejects parent %s with child %s', (parentCompatibility, compatibility) => {
    const parent = createCategory({
      id: parentId,
      name: 'Serviços',
      compatibility: parentCompatibility,
    });

    expect(() => createCategory({ ...input, parentId, compatibility }, [parent])).toThrow(
      'Category compatibility exceeds parent compatibility',
    );
  });

  test.each([
    ['both', 'income'],
    ['both', 'expense'],
    ['both', 'both'],
    ['income', 'income'],
    ['expense', 'expense'],
  ])('allows parent %s with child %s', (parentCompatibility, compatibility) => {
    const parent = createCategory({
      id: parentId,
      name: 'Serviços',
      compatibility: parentCompatibility,
    });
    const child = createCategory({ ...input, parentId: parentId.toUpperCase(), compatibility }, [
      parent,
    ]);

    expect(child.parentId).toBe(parentId);
    expect(child.compatibility).toBe(compatibility);
  });

  test.each([
    [{ id: 123 }, TypeError],
    [{ id: 'invalid-id' }, RangeError],
    [{ id: '123e4567-e89b-12d3-a456-426614174001' }, RangeError],
    [{ parentId: 123 }, TypeError],
    [{ parentId: '' }, RangeError],
    [{ name: null }, TypeError],
    [{ name: '  \t ' }, RangeError],
    [{ compatibility: null }, TypeError],
    [{ compatibility: 'other' }, RangeError],
    [{ isActive: null }, TypeError],
    [{ isActive: 'false' }, TypeError],
  ])('rejects invalid category fields %j', (fields, ErrorClass) => {
    expect(() => createCategory({ ...input, ...fields })).toThrow(ErrorClass);
  });

  test('rejects a collection with an invalid type', () => {
    expect(() => createCategory(input, null)).toThrow(TypeError);
  });
});

describe('category availability', () => {
  const root = {
    id: '123e4567-e89b-42d3-a456-426614174011',
    name: 'Moradia',
    compatibility: 'expense',
  };
  const child = {
    id: '123e4567-e89b-42d3-a456-426614174012',
    name: 'Serviços',
    parentId: root.id,
    compatibility: 'expense',
  };
  const grandchild = {
    id: '123e4567-e89b-42d3-a456-426614174013',
    name: 'Energia',
    parentId: child.id,
    compatibility: 'expense',
  };

  test('defaults to available and accepts a category saved as inactive', () => {
    const active = createCategory(root);
    const inactive = createCategory({ ...root, isActive: false });

    expect(isCategoryAvailable(active.id.toUpperCase(), [active])).toBe(true);
    expect(inactive.isActive).toBe(false);
    expect(isCategoryAvailable(inactive.id, [inactive])).toBe(false);
  });

  test('returns an immutable copy with the same category identity when changing activation', () => {
    const original = createCategory(root);
    const inactive = setCategoryActive(original, false);

    expect(inactive).toEqual({ ...original, isActive: false });
    expect(Object.isFrozen(inactive)).toBe(true);
    expect(original.isActive).toBe(true);
  });

  test('blocks descendants at any level while an ancestor is inactive', () => {
    const parent = createCategory(root);
    const descendant = createCategory(child, [parent]);
    const leaf = createCategory(grandchild, [parent, descendant]);
    const inactiveParent = setCategoryActive(parent, false);

    expect(isCategoryAvailable(leaf.id, [parent, descendant, leaf])).toBe(true);
    expect(isCategoryAvailable(descendant.id, [inactiveParent, descendant, leaf])).toBe(false);
    expect(isCategoryAvailable(leaf.id, [inactiveParent, descendant, leaf])).toBe(false);
    expect(descendant.isActive).toBe(true);
    expect(leaf.isActive).toBe(true);
  });

  test('preserves a descendant deactivated on its own when a superior is reactivated', () => {
    const parent = createCategory(root);
    const descendant = createCategory({ ...child, isActive: false }, [parent]);
    const leaf = createCategory(grandchild, [parent, descendant]);
    const sibling = createCategory(
      { ...child, id: '123e4567-e89b-42d3-a456-426614174014', name: 'Aluguel' },
      [parent, descendant, leaf],
    );
    const inactiveParent = setCategoryActive(parent, false);
    const reactivatedParent = setCategoryActive(inactiveParent, true);
    const categories = [reactivatedParent, descendant, leaf, sibling];

    expect(isCategoryAvailable(sibling.id, [inactiveParent, descendant, leaf, sibling])).toBe(
      false,
    );
    expect(isCategoryAvailable(sibling.id, categories)).toBe(true);
    expect(isCategoryAvailable(descendant.id, categories)).toBe(false);
    expect(isCategoryAvailable(leaf.id, categories)).toBe(false);
    expect(descendant.isActive).toBe(false);
  });

  test('treats a category from the previous cycle as active by default', () => {
    const legacyCategory = { ...root, parentId: null };

    expect(isCategoryAvailable(legacyCategory.id, [legacyCategory])).toBe(true);
  });

  test('rejects an invalid activation state', () => {
    const category = createCategory(root);

    expect(() => setCategoryActive(category, 'false')).toThrow(TypeError);
    expect(() => isCategoryAvailable(category.id, [{ ...category, isActive: null }])).toThrow(
      TypeError,
    );
  });

  test('rejects a missing category or ancestor in the hierarchy', () => {
    const parent = createCategory(root);
    const descendant = createCategory(child, [parent]);

    expect(() => isCategoryAvailable(parent.id, [])).toThrow(RangeError);
    expect(() => isCategoryAvailable(descendant.id, [descendant])).toThrow(RangeError);
  });

  test('rejects a cycle in a supplied hierarchy', () => {
    const parent = createCategory(root);
    const descendant = createCategory(child, [parent]);
    const cyclicParent = { ...parent, parentId: descendant.id };

    expect(() => isCategoryAvailable(descendant.id, [cyclicParent, descendant])).toThrow(
      'Category hierarchy contains a cycle',
    );
  });
});

describe('renameCategory', () => {
  const root = {
    id: '123e4567-e89b-42d3-a456-426614174101',
    name: 'Moradia',
    compatibility: 'expense',
  };
  const categoryId = '123e4567-e89b-42d3-a456-426614174102';

  test('normalizes the name and preserves the identity, parent and own activation', () => {
    const parent = createCategory(root);
    const category = createCategory(
      { ...root, id: categoryId, name: 'Energia', parentId: parent.id, isActive: false },
      [parent],
    );
    const renamed = renameCategory(category, '  Energia   Ele\u0301trica  ', [parent, category]);

    expect(renamed).toEqual({ ...category, name: 'Energia Elétrica' });
    expect(Object.isFrozen(renamed)).toBe(true);
    expect(category.name).toBe('Energia');
  });

  test('allows a capitalization change on the same category', () => {
    const category = createCategory(root);

    expect(renameCategory(category, 'MORADIA', [category])).toEqual({
      ...category,
      name: 'MORADIA',
    });
  });

  test('rejects the equivalent name of another category in the same level', () => {
    const category = createCategory(root);
    const sibling = createCategory({ ...root, id: categoryId, name: 'Saúde' }, [category]);

    expect(() => renameCategory(category, '  SAU\u0301DE  ', [category, sibling])).toThrow(
      'Category name already exists under the same parent',
    );
    expect(category.name).toBe('Moradia');
  });

  test('allows using a name from a different level', () => {
    const parent = createCategory(root);
    const child = createCategory(
      { ...root, id: categoryId, name: 'Energia', parentId: parent.id },
      [parent],
    );

    expect(renameCategory(parent, 'Energia', [parent, child]).name).toBe('Energia');
  });

  test.each([
    [null, TypeError],
    ['  ', RangeError],
  ])('rejects invalid names %j', (name, ErrorClass) => {
    const category = createCategory(root);

    expect(() => renameCategory(category, name, [category])).toThrow(ErrorClass);
  });
});

describe('moveCategory', () => {
  const firstId = '123e4567-e89b-42d3-a456-426614174131';
  const secondId = '123e4567-e89b-42d3-a456-426614174132';
  const childId = '123e4567-e89b-42d3-a456-426614174133';
  const leafId = '123e4567-e89b-42d3-a456-426614174134';
  const unavailableId = '123e4567-e89b-42d3-a456-426614174135';

  function createHierarchy() {
    const first = createCategory({ id: firstId, name: 'Moradia', compatibility: 'expense' });
    const second = createCategory({ id: secondId, name: 'Serviços', compatibility: 'both' }, [
      first,
    ]);
    const child = createCategory(
      { id: childId, name: 'Energia', parentId: firstId, compatibility: 'expense' },
      [first, second],
    );
    const leaf = createCategory(
      { id: leafId, name: 'Iluminação', parentId: childId, compatibility: 'expense' },
      [first, second, child],
    );
    return { first, second, child, leaf, categories: [first, second, child, leaf] };
  }

  test('moves a category to a different parent and to the root with the same identity', () => {
    const { first, second, child, leaf, categories } = createHierarchy();
    const moved = moveCategory(child, secondId.toUpperCase(), categories);
    const root = moveCategory(moved, null, [first, second, moved, leaf]);

    expect(moved).toEqual({ ...child, parentId: secondId });
    expect(root).toEqual({ ...child, parentId: null });
    expect(Object.isFrozen(moved)).toBe(true);
    expect(leaf.parentId).toBe(child.id);
    expect(child.parentId).toBe(first.id);
  });

  test('derives unavailability after a move under an inactive parent', () => {
    const { first, child, leaf, categories } = createHierarchy();
    const unavailable = createCategory(
      { id: unavailableId, name: 'Antigas', compatibility: 'expense', isActive: false },
      categories,
    );
    const moved = moveCategory(child, unavailableId, [...categories, unavailable]);

    expect(moved.isActive).toBe(true);
    expect(leaf.isActive).toBe(true);
    expect(isCategoryAvailable(leaf.id, [first, unavailable, moved, leaf])).toBe(false);
  });

  test.each([firstId, childId, leafId])(
    'rejects a move under itself or descendant %s',
    (parentId) => {
      const { first, categories } = createHierarchy();

      expect(() => moveCategory(first, parentId, categories)).toThrow(RangeError);
    },
  );

  test('rejects a destination with an equivalent category name', () => {
    const { child, categories } = createHierarchy();
    const existing = createCategory(
      { id: unavailableId, name: ' ENERGIA ', parentId: secondId, compatibility: 'expense' },
      categories,
    );

    expect(() => moveCategory(child, secondId, [...categories, existing])).toThrow(
      'Category name already exists under the same parent',
    );
  });

  test('rejects an incompatible parent or a nonexistent parent', () => {
    const { child, categories } = createHierarchy();
    const income = createCategory(
      { id: unavailableId, name: 'Receitas', compatibility: 'income' },
      categories,
    );

    expect(() => moveCategory(child, income.id, [...categories, income])).toThrow(
      'Category compatibility exceeds parent compatibility',
    );
    expect(() => moveCategory(child, unavailableId, categories)).toThrow(
      'Parent category does not exist',
    );
  });
});

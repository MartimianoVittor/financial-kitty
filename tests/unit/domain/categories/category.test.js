import { describe, expect, test } from 'vitest';

import {
  createCategory,
  isCategoryAvailable,
  mergeCategories,
  moveCategory,
  moveChildrenAndTrashCategory,
  previewCategoryMerge,
  renameCategory,
  restoreCategory,
  setCategoryActive,
  trashCategory,
  trashCategoryBranch,
  validateCategoryAssignment,
} from '../../../../src/domain/categories/category.js';

describe('category merge', () => {
  const source = createCategory({
    id: '123e4567-e89b-42d3-a456-426614174061',
    name: 'Internet antiga',
    compatibility: 'both',
    isActive: false,
  });
  const destination = createCategory({
    id: '123e4567-e89b-42d3-a456-426614174062',
    name: 'Internet',
    compatibility: 'expense',
  });
  const transaction = Object.freeze({
    id: '123e4567-e89b-42d3-a456-426614174063',
    categoryId: source.id,
    type: 'expense',
    description: 'Conta de internet',
    competenceDate: '2026-11-01',
    dueDate: '2026-11-15',
    dueTimeZone: 'Europe/Lisbon',
    originalAmount: Object.freeze({ amountMinor: 12500, currency: 'BRL', scale: 2 }),
  });
  const categories = [source, destination];
  const child = createCategory(
    {
      id: '123e4567-e89b-42d3-a456-426614174065',
      name: 'Fibra',
      parentId: source.id,
      compatibility: 'expense',
    },
    categories,
  );
  const grandchild = createCategory(
    {
      id: '123e4567-e89b-42d3-a456-426614174066',
      name: 'Instalação',
      parentId: child.id,
      compatibility: 'expense',
      isActive: false,
    },
    [...categories, child],
  );

  test('previews direct links and changes only their category when merging an inactive leaf', () => {
    const unclassified = { ...transaction, id: 'legacy', categoryId: undefined };
    const alreadyAtDestination = { ...transaction, id: 'existing', categoryId: destination.id };
    const transactions = [unclassified, alreadyAtDestination, transaction];
    const plan = previewCategoryMerge(source.id, destination.id, categories, transactions);

    expect(plan.sourcePath).toBe(source.name);
    expect(plan.destinationPath).toBe(destination.name);
    expect(plan.transactions.map(({ id }) => id)).toEqual([transaction.id]);
    expect(mergeCategories(plan, categories, transactions)).toEqual({
      source: { ...source, isDeleted: true },
      movedCategories: [],
      transactions: [{ ...transaction, categoryId: destination.id }],
    });
    expect(transaction.categoryId).toBe(source.id);
    expect(source.isDeleted).toBeUndefined();
  });

  test('allows merging a source with no linked transactions', () => {
    const plan = previewCategoryMerge(source.id, destination.id, categories, []);

    expect(plan.transactions).toEqual([]);
    expect(mergeCategories(plan, categories, []).source.isDeleted).toBe(true);
  });

  test('rejects a destination unavailable through its parent', () => {
    const unavailableDestination = { ...destination, parentId: source.id };
    const anotherSource = { ...source, id: '123e4567-e89b-42d3-a456-426614174064' };
    expect(() =>
      previewCategoryMerge(
        anotherSource.id,
        destination.id,
        [source, unavailableDestination, anotherSource],
        [],
      ),
    ).toThrow('Merge destination is unavailable');
  });

  test('rejects the source itself, a trashed source and a destination inside the source branch', () => {
    expect(() => previewCategoryMerge(source.id, source.id, categories, [])).toThrow(
      'Merge destination must differ from source',
    );
    expect(() =>
      previewCategoryMerge(
        source.id,
        destination.id,
        [{ ...source, isDeleted: true }, destination],
        [],
      ),
    ).toThrow('Category is in the trash');
    expect(() =>
      previewCategoryMerge(source.id, grandchild.id, [...categories, child, grandchild], []),
    ).toThrow('Merge destination cannot be within the source branch');
  });

  test('previews direct children moved with their branches and keeps trashed siblings in place', () => {
    const trashedChild = {
      ...child,
      id: '123e4567-e89b-42d3-a456-426614174067',
      name: 'Cabo',
      isDeleted: true,
    };
    const hierarchy = [...categories, child, grandchild, trashedChild];
    const grandchildTransaction = {
      ...transaction,
      id: '123e4567-e89b-42d3-a456-426614174068',
      categoryId: grandchild.id,
    };
    const transactions = [transaction, grandchildTransaction];
    const preview = previewCategoryMerge(source.id, destination.id, hierarchy, transactions);

    expect(preview.branches).toEqual([
      { fromPath: 'Internet antiga / Fibra', toPath: 'Internet / Fibra' },
    ]);
    expect(preview.retainedInTrash).toEqual(['Internet antiga / Cabo']);
    expect(preview.transactions.map(({ id }) => id)).toEqual([transaction.id]);

    const merged = mergeCategories(preview, hierarchy, transactions);
    expect(merged.source).toEqual({ ...source, isDeleted: true });
    expect(merged.movedCategories).toEqual([{ ...child, parentId: destination.id }]);
    expect(merged.transactions).toEqual([{ ...transaction, categoryId: destination.id }]);
    const mergedHierarchy = [
      merged.source,
      destination,
      ...merged.movedCategories,
      grandchild,
      trashedChild,
    ];
    expect(isCategoryAvailable(child.id, hierarchy)).toBe(false);
    expect(isCategoryAvailable(child.id, mergedHierarchy)).toBe(true);
    expect(isCategoryAvailable(grandchild.id, mergedHierarchy)).toBe(false);
  });

  test('permits an ancestor as destination when the new sibling names and types are valid', () => {
    const ancestor = { ...destination, compatibility: 'both' };
    const nestedSource = moveCategory(source, ancestor.id, [source, ancestor]);
    const hierarchy = [ancestor, nestedSource, child];
    const preview = previewCategoryMerge(source.id, ancestor.id, hierarchy, []);

    expect(mergeCategories(preview, hierarchy, []).movedCategories).toEqual([
      { ...child, parentId: ancestor.id },
    ]);
  });

  test('resolves a reserved name and an incompatible branch in the final hierarchy', () => {
    const namesake = {
      ...child,
      id: '123e4567-e89b-42d3-a456-426614174067',
      parentId: destination.id,
      isDeleted: true,
    };
    const incompatible = {
      ...child,
      id: '123e4567-e89b-42d3-a456-426614174068',
      name: 'Serviços',
      compatibility: 'both',
    };
    const hierarchy = [...categories, child, namesake, incompatible];
    const draft = previewCategoryMerge(source.id, destination.id, hierarchy, []);
    expect(draft.branchConflicts).toEqual([
      expect.objectContaining({ id: child.id, reasons: ['reservedName'] }),
      expect.objectContaining({ id: incompatible.id, reasons: ['invalidParent'] }),
    ]);
    expect(() => mergeCategories(draft, hierarchy, [])).toThrow(
      'Category merge has unresolved conflicts',
    );

    const plan = previewCategoryMerge(source.id, destination.id, hierarchy, [], {
      branches: [
        { id: child.id, name: '  Serviços  ' },
        { id: incompatible.id, parentId: null, name: 'Serviços gerais' },
      ],
    });
    expect(plan.branchConflicts).toEqual([]);
    expect(plan.branches).toEqual([
      { fromPath: 'Internet antiga / Fibra', toPath: 'Internet / Serviços' },
      { fromPath: 'Internet antiga / Serviços', toPath: 'Serviços gerais' },
    ]);
    expect(mergeCategories(plan, hierarchy, []).movedCategories).toEqual([
      { ...child, parentId: destination.id, name: 'Serviços' },
      { ...incompatible, parentId: null, name: 'Serviços gerais' },
    ]);
  });

  test('rejects equivalent names proposed for two branches and a parent in the source branch', () => {
    const sibling = { ...child, id: '123e4567-e89b-42d3-a456-426614174067', name: 'Cabo' };
    const hierarchy = [...categories, child, grandchild, sibling];

    const duplicate = previewCategoryMerge(source.id, destination.id, hierarchy, [], {
      branches: [{ id: sibling.id, name: '  FIBRA ' }],
    });
    expect(duplicate.branchConflicts).toEqual([
      expect.objectContaining({ id: child.id, reasons: ['reservedName'] }),
      expect.objectContaining({ id: sibling.id, reasons: ['reservedName'] }),
    ]);

    const cyclic = previewCategoryMerge(source.id, destination.id, hierarchy, [], {
      branches: [{ id: child.id, parentId: grandchild.id }],
    });
    expect(cyclic.branchConflicts).toEqual([
      expect.objectContaining({ id: child.id, reasons: ['invalidParent'] }),
    ]);
  });

  test('routes only incompatible direct transactions by type and revalidates the alternate path', () => {
    const alternate = {
      ...destination,
      id: '123e4567-e89b-42d3-a456-426614174067',
      name: 'Reembolsos',
      compatibility: 'income',
    };
    const income = {
      ...transaction,
      id: '123e4567-e89b-42d3-a456-426614174068',
      type: 'income',
    };
    const hierarchy = [...categories, alternate];
    const records = [transaction, income];
    const draft = previewCategoryMerge(source.id, destination.id, hierarchy, records);
    expect(draft.transactionConflicts).toEqual([{ type: 'income', count: 1 }]);
    expect(() => mergeCategories(draft, hierarchy, records)).toThrow(
      'Category merge has unresolved conflicts',
    );
    const plan = previewCategoryMerge(source.id, destination.id, hierarchy, records, {
      transactions: [{ type: 'income', destinationId: alternate.id }],
    });
    expect(plan.transactions.map(({ destinationPath }) => destinationPath)).toEqual([
      'Internet',
      'Reembolsos',
    ]);
    expect(mergeCategories(plan, hierarchy, records).transactions).toEqual([
      { ...transaction, categoryId: destination.id },
      { ...income, categoryId: alternate.id },
    ]);
    expect(() =>
      mergeCategories(plan, [source, destination, { ...alternate, name: 'Receitas' }], records),
    ).toThrow('Category merge changed since confirmation');
    expect(() =>
      mergeCategories(plan, [source, destination, { ...alternate, isActive: false }], records),
    ).toThrow('Category merge changed since confirmation');
  });

  test('rejects a changed descendant or a new child after preview', () => {
    const hierarchy = [...categories, child, grandchild];
    const plan = previewCategoryMerge(source.id, destination.id, hierarchy, []);
    const renamedGrandchild = renameCategory(grandchild, 'Ativação', hierarchy);
    const newChild = { ...child, id: '123e4567-e89b-42d3-a456-426614174067', name: 'Cabo' };

    expect(() => mergeCategories(plan, [...categories, child, renamedGrandchild], [])).toThrow(
      'Category merge changed since confirmation',
    );
    expect(() => mergeCategories(plan, [...hierarchy, newChild], [])).toThrow(
      'Category merge changed since confirmation',
    );
  });

  test('rejects a new direct link or a changed destination path after preview', () => {
    const plan = previewCategoryMerge(source.id, destination.id, categories, [transaction]);
    const added = { ...transaction, id: '123e4567-e89b-42d3-a456-426614174064' };
    const renamed = { ...destination, name: 'Internet residencial' };

    expect(() => mergeCategories(plan, categories, [transaction, added])).toThrow(
      'Category merge changed since confirmation',
    );
    expect(() => mergeCategories(plan, [source, renamed], [transaction])).toThrow(
      'Category merge changed since confirmation',
    );
  });
});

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

describe('category trash', () => {
  const parent = createCategory({
    id: '123e4567-e89b-42d3-a456-426614174151',
    name: 'Moradia',
    compatibility: 'expense',
  });
  const leaf = createCategory(
    {
      id: '123e4567-e89b-42d3-a456-426614174152',
      name: 'Saúde',
      parentId: parent.id,
      compatibility: 'expense',
      isActive: false,
    },
    [parent],
  );

  test('blocks new assignments to a category in the trash even if it was active', () => {
    const deleted = { ...leaf, isActive: true, isDeleted: true };

    expect(() => validateCategoryAssignment(leaf.id, 'expense', [parent, deleted])).toThrow(
      'Category is unavailable for this transaction',
    );
  });

  test('preserves the identity, parent and own activation through trash and restoration', () => {
    const deleted = trashCategory(leaf, [parent, leaf]);
    const restored = restoreCategory(deleted, [parent, deleted]);

    expect(deleted).toEqual({ ...leaf, isDeleted: true });
    expect(restored).toEqual({ ...leaf, isDeleted: false });
    expect(isCategoryAvailable(leaf.id, [parent, restored])).toBe(false);
    expect(Object.isFrozen(deleted)).toBe(true);
    expect(Object.isFrozen(restored)).toBe(true);
    expect(leaf.isDeleted).toBeUndefined();
  });

  test.each([leaf, { ...leaf, isDeleted: true }])(
    'rejects trashing a category with a linked child',
    (child) => {
      expect(() => trashCategory(parent, [parent, child])).toThrow(
        'Category with children cannot be trashed',
      );
    },
  );

  test('keeps equivalent names reserved and blocks edits while a category is in the trash', () => {
    const deleted = { ...leaf, isDeleted: true };
    const categories = [parent, deleted];
    const newId = '123e4567-e89b-42d3-a456-426614174153';

    expect(() =>
      createCategory({ ...leaf, id: newId, name: '  SAU\u0301DE  ' }, categories),
    ).toThrow('Category name already exists under the same parent');
    expect(() => createCategory({ ...leaf, id: newId, parentId: leaf.id }, categories)).toThrow(
      'Parent category is in the trash',
    );
    expect(() => moveCategory(deleted, null, categories)).toThrow('Category is in the trash');
    expect(() => renameCategory(deleted, 'Energia', categories)).toThrow(
      'Category is in the trash',
    );
    expect(() => setCategoryActive(deleted, true)).toThrow('Category is in the trash');
  });

  test('validates the original placement on restoration', () => {
    const deleted = { ...leaf, isDeleted: true };
    const duplicate = { ...leaf, id: '123e4567-e89b-42d3-a456-426614174154' };

    expect(() => restoreCategory(deleted, [deleted])).toThrow('Parent category does not exist');
    expect(() => restoreCategory(deleted, [parent, deleted, duplicate])).toThrow(
      'Category name already exists under the same parent',
    );
  });

  test('trashes a branch by ancestry and keeps a namesake in another branch', () => {
    const otherParent = createCategory({
      ...parent,
      id: '123e4567-e89b-42d3-a456-426614174155',
      name: 'Trabalho',
    });
    const namesake = createCategory(
      {
        ...leaf,
        id: '123e4567-e89b-42d3-a456-426614174156',
        parentId: otherParent.id,
        isActive: true,
      },
      [otherParent],
    );
    const nested = createCategory(
      { ...leaf, id: '123e4567-e89b-42d3-a456-426614174157', name: 'Consulta', parentId: leaf.id },
      [parent, leaf],
    );
    const updates = trashCategoryBranch(
      parent,
      [parent, leaf, otherParent, namesake, nested],
      [nested.id, leaf.id],
    );
    expect(updates).toEqual([
      { ...parent, isDeleted: true },
      { ...leaf, isDeleted: true },
      { ...nested, isDeleted: true },
    ]);
    expect(() =>
      validateCategoryAssignment(namesake.id, 'expense', [...updates, otherParent, namesake]),
    ).not.toThrow();
    expect(leaf.isDeleted).toBeUndefined();
  });

  test('rejects incomplete, duplicate or stale confirmations before changing any category', () => {
    const missing = '123e4567-e89b-42d3-a456-426614174158';
    for (const confirmedIds of [[], [leaf.id, leaf.id], [missing]]) {
      expect(() => trashCategoryBranch(parent, [parent, leaf], confirmedIds)).toThrow(
        'Category branch changed since confirmation',
      );
    }
    expect(parent.isDeleted).toBeUndefined();
    expect(leaf.isDeleted).toBeUndefined();
  });

  test('keeps already trashed children excluded after restoring their parent', () => {
    const deletedLeaf = { ...leaf, isDeleted: true };
    const [deletedParent] = trashCategoryBranch(parent, [parent, deletedLeaf], []);
    expect(() => restoreCategory(deletedLeaf, [deletedParent, deletedLeaf])).toThrow(
      'Parent category is in the trash',
    );

    const restoredParent = restoreCategory(deletedParent, [deletedParent, deletedLeaf]);
    expect(isCategoryAvailable(restoredParent.id, [restoredParent, deletedLeaf])).toBe(true);
    expect(isCategoryAvailable(deletedLeaf.id, [restoredParent, deletedLeaf])).toBe(false);
    expect(restoreCategory(deletedLeaf, [restoredParent, deletedLeaf])).toEqual({
      ...leaf,
      isDeleted: false,
    });
  });
});

describe('moveChildrenAndTrashCategory', () => {
  const category = (suffix, name, parentId = null, compatibility = 'expense') =>
    Object.freeze({
      id: `123e4567-e89b-42d3-a456-4266141742${suffix}`,
      name,
      parentId,
      compatibility,
      isActive: true,
    });
  const home = category('01', 'Casa');
  const work = category('02', 'Trabalho');
  const internet = category('03', 'Internet', home.id);
  const fiber = category('04', 'Fibra', internet.id);
  const power = category('05', 'Energia', home.id);
  const archived = { ...category('06', 'Água', home.id), isDeleted: true };
  const categories = [home, work, internet, power, fiber, archived];

  test('moves each direct child, keeps its nested categories and only trashes the selected parent', () => {
    const updates = moveChildrenAndTrashCategory(home, categories, [
      { id: internet.id, parentId: work.id },
      { id: power.id, parentId: null },
    ]);
    expect(updates).toEqual([
      { ...home, isDeleted: true },
      { ...internet, parentId: work.id },
      { ...power, parentId: null },
    ]);
    const next = [...updates, work, fiber, archived];
    expect(isCategoryAvailable(fiber.id, next)).toBe(true);
    expect(isCategoryAvailable(archived.id, next)).toBe(false);
    expect(restoreCategory(updates[0], next)).toEqual({ ...home, isDeleted: false });
    expect(internet.parentId).toBe(home.id);
  });

  test('rejects missing, duplicate or unrelated children in a confirmed move', () => {
    for (const destinations of [
      [{ id: internet.id, parentId: null }],
      [
        { id: internet.id, parentId: null },
        { id: internet.id, parentId: work.id },
      ],
      [
        { id: internet.id, parentId: null },
        { id: fiber.id, parentId: work.id },
      ],
    ]) {
      expect(() => moveChildrenAndTrashCategory(home, categories, destinations)).toThrow(
        'Category children changed since confirmation',
      );
    }
  });

  test('rejects targets in the original branch and uses the existing placement rules outside it', () => {
    const income = category('07', 'Receitas', null, 'income');
    const duplicate = { ...category('08', 'Energia', work.id), isDeleted: true };
    const current = [...categories, income, duplicate];
    const attempt = (parentId) =>
      moveChildrenAndTrashCategory(home, current, [
        { id: internet.id, parentId: null },
        { id: power.id, parentId },
      ]);

    expect(() => attempt(fiber.id)).toThrow('Category cannot be moved within the trashed branch');
    expect(() => attempt(income.id)).toThrow('Category compatibility exceeds parent compatibility');
    expect(() => attempt(work.id)).toThrow('Category name already exists under the same parent');
    expect(home.isDeleted).toBeUndefined();
    expect(internet.parentId).toBe(home.id);
  });
});

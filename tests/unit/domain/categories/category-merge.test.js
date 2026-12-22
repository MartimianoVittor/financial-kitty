import { describe, expect, test } from 'vitest';

import {
  mergeCategories,
  previewCategoryMerge,
} from '../../../../src/domain/categories/category-merge.js';
import {
  createCategory,
  isCategoryAvailable,
  moveCategory,
  renameCategory,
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

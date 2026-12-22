import { describe, expect, test, vi } from 'vitest';

import {
  changeCategoryActivation,
  listCategories,
  registerCategory,
  restoreCategory,
  trashCategory,
} from '../../../../src/application/categories/category-use-cases.js';

const input = Object.freeze({
  id: '123e4567-e89b-42d3-a456-426614174030',
  name: '  Moradia  ',
  compatibility: 'expense',
  isActive: false,
});

describe('changeCategoryActivation', () => {
  test('returns the category confirmed by the storage transaction', async () => {
    let confirmChange;
    const changeDone = new Promise((resolve) => {
      confirmChange = resolve;
    });
    const repository = { setActive: vi.fn().mockReturnValue(changeDone) };
    const updated = Object.freeze({ ...input, isActive: true });
    let returned = false;
    const change = changeCategoryActivation(input.id, true, repository).then((category) => {
      returned = true;
      return category;
    });

    await Promise.resolve();
    expect(repository.setActive).toHaveBeenCalledExactlyOnceWith(input.id, true);
    expect(returned).toBe(false);
    confirmChange(updated);
    await expect(change).resolves.toBe(updated);
  });

  test('propagates an activation write failure', async () => {
    const failure = new Error('Activation write failed');
    const repository = { setActive: vi.fn().mockRejectedValue(failure) };

    await expect(changeCategoryActivation(input.id, false, repository)).rejects.toBe(failure);
  });
});

describe('registerCategory', () => {
  test('generates a local UUID and returns the repository result after insertion', async () => {
    let confirmInsert;
    const insertDone = new Promise((resolve) => {
      confirmInsert = resolve;
    });
    const repository = { insert: vi.fn().mockReturnValue(insertDone) };
    let returned = false;
    const registration = registerCategory(input, repository).then((category) => {
      returned = true;
      return category;
    });

    await Promise.resolve();
    expect(repository.insert).toHaveBeenCalledOnce();
    expect(returned).toBe(false);
    const [submitted] = repository.insert.mock.calls[0];
    expect(submitted.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(submitted.id).not.toBe(input.id);
    expect(submitted).toEqual({ ...input, id: submitted.id });
    expect(input.id).toBe('123e4567-e89b-42d3-a456-426614174030');

    const storedCategory = Object.freeze({ ...submitted, name: 'Moradia', parentId: null });
    confirmInsert(storedCategory);
    await expect(registration).resolves.toBe(storedCategory);
  });

  test.each([new RangeError('Duplicate category name'), new Error('Insert failed')])(
    'propagates the repository failure %s',
    async (failure) => {
      const repository = { insert: vi.fn().mockRejectedValue(failure) };

      await expect(registerCategory(input, repository)).rejects.toBe(failure);
      expect(repository.insert).toHaveBeenCalledOnce();
    },
  );
});

describe('listCategories', () => {
  test('returns an empty list from an empty repository', async () => {
    const repository = { list: vi.fn().mockResolvedValue([]) };

    await expect(listCategories(repository)).resolves.toEqual([]);
    expect(repository.list).toHaveBeenCalledOnce();
  });

  test('includes inactive categories and preserves the repository order', async () => {
    const storedCategories = Object.freeze([
      { name: 'Moradia', isActive: true },
      { name: 'Energia', isActive: false },
    ]);
    const repository = { list: vi.fn().mockResolvedValue(storedCategories) };

    await expect(listCategories(repository)).resolves.toEqual(storedCategories);
    expect(repository.list).toHaveBeenCalledOnce();
  });

  test('propagates read failures', async () => {
    const failure = new Error('Read failed');
    const repository = { list: vi.fn().mockRejectedValue(failure) };

    await expect(listCategories(repository)).rejects.toBe(failure);
  });
});

test('returns the result confirmed by the repository when trashing and restoring a category', async () => {
  const deleted = { ...input, isDeleted: true };
  const restored = { ...input, isDeleted: false };
  const repository = {
    trash: vi.fn().mockResolvedValue(deleted),
    restore: vi.fn().mockResolvedValue(restored),
  };

  await expect(trashCategory(input.id, repository)).resolves.toBe(deleted);
  await expect(restoreCategory(input.id, repository)).resolves.toBe(restored);
  expect(repository.trash).toHaveBeenCalledExactlyOnceWith(input.id);
  expect(repository.restore).toHaveBeenCalledExactlyOnceWith(input.id);
});

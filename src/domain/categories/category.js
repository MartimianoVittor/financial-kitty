const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const COMPATIBILITIES = ['income', 'expense', 'both'];

export class CategoryAssignmentError extends RangeError {}

export function createCategory(
  { id, name, parentId = null, compatibility, isActive = true },
  existingCategories = [],
) {
  validateCategoryCollection(existingCategories);

  if (typeof compatibility !== 'string') {
    throw new TypeError('Category compatibility must be a string');
  }

  if (!COMPATIBILITIES.includes(compatibility)) {
    throw new RangeError('Category compatibility must be income, expense or both');
  }

  const category = {
    id: normalizeCategoryId(id),
    name: normalizeCategoryName(name),
    parentId: parentId === null ? null : normalizeCategoryId(parentId),
    compatibility,
    isActive: validateCategoryActivation(isActive),
  };

  validateCategoryPlacement(category, existingCategories);
  return Object.freeze(category);
}

export function setCategoryActive(category, isActive) {
  return Object.freeze({
    ...category,
    id: normalizeCategoryId(category?.id),
    isActive: validateCategoryActivation(isActive),
  });
}

export function renameCategory(category, name, existingCategories) {
  validateCategoryCollection(existingCategories);
  const renamed = {
    ...category,
    id: normalizeCategoryId(category?.id),
    name: normalizeCategoryName(name),
  };
  validateUniqueCategoryName(renamed, existingCategories);
  return Object.freeze(renamed);
}

export function moveCategory(category, parentId, existingCategories) {
  validateCategoryCollection(existingCategories);
  const moved = {
    ...category,
    id: normalizeCategoryId(category?.id),
    parentId: parentId === null ? null : normalizeCategoryId(parentId),
  };
  validateUniqueCategoryName(moved, existingCategories);
  validateCategoryParent(moved, existingCategories);

  if (moved.parentId !== null) {
    for (const ancestor of categoryAndAncestors(moved.parentId, existingCategories)) {
      if (ancestor.id === moved.id) {
        throw new RangeError('Category cannot be moved below a descendant');
      }
    }
  }
  return Object.freeze(moved);
}

export function isCategoryAvailable(id, categories) {
  let available = true;
  for (const { isActive = true } of categoryAndAncestors(id, categories)) {
    const ownActivation = validateCategoryActivation(isActive);
    available = available && ownActivation;
  }
  return available;
}

function* categoryAndAncestors(id, categories) {
  validateCategoryCollection(categories);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const visited = new Set();
  let categoryId = normalizeCategoryId(id);

  while (categoryId !== null) {
    const category = categoriesById.get(categoryId);
    if (!category) {
      throw new RangeError('Category does not exist in the hierarchy');
    }

    if (visited.has(categoryId)) {
      throw new RangeError('Category hierarchy contains a cycle');
    }

    visited.add(categoryId);
    yield category;
    categoryId = category.parentId;
  }
}

export function canAssignCategory(category, transactionType, categories) {
  return (
    (category.compatibility === 'both' || category.compatibility === transactionType) &&
    isCategoryAvailable(category.id, categories)
  );
}

export function validateCategoryAssignment(id, transactionType, categories) {
  const category = categories.find((candidate) => candidate.id === id);
  if (!category || !canAssignCategory(category, transactionType, categories)) {
    throw new CategoryAssignmentError('Category is unavailable for this transaction');
  }
}

function validateCategoryCollection(categories) {
  if (!Array.isArray(categories)) {
    throw new TypeError('Existing categories must be an array');
  }
}

function validateCategoryActivation(isActive) {
  if (typeof isActive !== 'boolean') {
    throw new TypeError('Category activation must be a boolean');
  }

  return isActive;
}

export function normalizeCategoryId(id) {
  if (typeof id !== 'string') {
    throw new TypeError('Category ID must be a string');
  }

  const normalizedId = id.toLowerCase();
  if (!UUID_V4_PATTERN.test(normalizedId)) {
    throw new RangeError('Category ID must be a UUID v4');
  }

  return normalizedId;
}

function normalizeCategoryName(name) {
  if (typeof name !== 'string') {
    throw new TypeError('Category name must be a string');
  }

  const normalizedName = name.trim().replace(/\s+/g, ' ').normalize('NFC');
  if (normalizedName === '') {
    throw new RangeError('Category name must not be blank');
  }

  return normalizedName;
}

function validateCategoryPlacement({ id, name, parentId, compatibility }, existingCategories) {
  if (existingCategories.some((category) => category.id === id)) {
    throw new RangeError('Category ID already exists');
  }

  validateUniqueCategoryName({ id, name, parentId }, existingCategories);
  validateCategoryParent({ id, parentId, compatibility }, existingCategories);
}

function validateCategoryParent({ id, parentId, compatibility }, existingCategories) {
  if (parentId === null) {
    return;
  }

  if (parentId === id) {
    throw new RangeError('Category cannot be its own parent');
  }

  const parent = existingCategories.find((category) => category.id === parentId);
  if (!parent) {
    throw new RangeError('Parent category does not exist');
  }

  if (parent.compatibility !== 'both' && parent.compatibility !== compatibility) {
    throw new RangeError('Category compatibility exceeds parent compatibility');
  }
}

function validateUniqueCategoryName({ id, name, parentId }, existingCategories) {
  const nameKey = name.toLowerCase();
  const hasDuplicateName = existingCategories.some(
    (category) =>
      category.id !== id &&
      category.parentId === parentId &&
      category.name.toLowerCase() === nameKey,
  );
  if (hasDuplicateName) {
    throw new RangeError('Category name already exists under the same parent');
  }
}

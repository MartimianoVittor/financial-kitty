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
  validateCategoryEditable(category);
  return Object.freeze({
    ...category,
    id: normalizeCategoryId(category?.id),
    isActive: validateCategoryActivation(isActive),
  });
}

export function renameCategory(category, name, existingCategories) {
  validateCategoryCollection(existingCategories);
  validateCategoryEditable(category);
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
  validateCategoryEditable(category);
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

export function trashCategory(category, existingCategories) {
  validateCategoryCollection(existingCategories);
  const id = normalizeCategoryId(category?.id);
  if (existingCategories.some((candidate) => candidate.parentId === id)) {
    throw new RangeError('Category with children cannot be trashed');
  }
  return Object.freeze({ ...category, id, isDeleted: true });
}

export function trashCategoryBranch(category, existingCategories, confirmedDescendantIds) {
  validateCategoryEditable(category);
  if (!Array.isArray(confirmedDescendantIds)) {
    throw new TypeError('Confirmed category IDs must be an array');
  }

  const descendants = listCategoryDescendants(category?.id, existingCategories).filter(
    (descendant) => descendant.isDeleted !== true,
  );
  const confirmedIds = new Set(confirmedDescendantIds.map(normalizeCategoryId));
  if (
    confirmedIds.size !== confirmedDescendantIds.length ||
    confirmedIds.size !== descendants.length ||
    descendants.some((descendant) => !confirmedIds.has(descendant.id))
  ) {
    throw new RangeError('Category branch changed since confirmation');
  }

  return [category, ...descendants].map((record) => Object.freeze({ ...record, isDeleted: true }));
}

export function moveChildrenAndTrashCategory(category, existingCategories, destinations) {
  validateCategoryEditable(category);
  if (!Array.isArray(destinations)) {
    throw new TypeError('Category destinations must be an array');
  }

  const id = normalizeCategoryId(category?.id);
  const descendants = listCategoryDescendants(id, existingCategories);
  const children = descendants.filter((child) => child.parentId === id && child.isDeleted !== true);
  const destinationsByChild = new Map(
    destinations.map(({ id: childId, parentId }) => [
      normalizeCategoryId(childId),
      parentId === null ? null : normalizeCategoryId(parentId),
    ]),
  );
  if (
    destinationsByChild.size !== destinations.length ||
    destinationsByChild.size !== children.length ||
    children.some((child) => !destinationsByChild.has(child.id))
  ) {
    throw new RangeError('Category children changed since confirmation');
  }

  const branchIds = new Set([id, ...descendants.map((descendant) => descendant.id)]);
  const finalCategories = [...existingCategories];
  const movedChildren = children.map((child) => {
    const parentId = destinationsByChild.get(child.id);
    if (branchIds.has(parentId)) {
      throw new RangeError('Category cannot be moved within the trashed branch');
    }
    const moved = moveCategory(child, parentId, finalCategories);
    finalCategories[finalCategories.indexOf(child)] = moved;
    return moved;
  });

  const deletedParent = Object.freeze({ ...category, id, isDeleted: true });
  return [deletedParent, ...movedChildren];
}

export function listCategoryDescendants(id, categories) {
  validateCategoryCollection(categories);
  const rootId = normalizeCategoryId(id);
  const childrenByParent = new Map();
  for (const category of categories) {
    const siblings = childrenByParent.get(category.parentId) ?? [];
    siblings.push(category);
    childrenByParent.set(category.parentId, siblings);
  }

  const visited = new Set([rootId]);
  const descendants = [];
  const pending = [rootId];
  for (let index = 0; index < pending.length; index += 1) {
    for (const child of childrenByParent.get(pending[index]) ?? []) {
      if (visited.has(child.id)) {
        throw new RangeError('Category hierarchy contains a cycle');
      }
      visited.add(child.id);
      descendants.push(child);
      pending.push(child.id);
    }
  }
  return descendants;
}

export function restoreCategory(category, existingCategories) {
  validateCategoryCollection(existingCategories);
  const id = normalizeCategoryId(category?.id);
  const restored = { ...category, id, isDeleted: false };
  validateUniqueCategoryName(restored, existingCategories);
  validateCategoryParent(restored, existingCategories);
  return Object.freeze(restored);
}

export function getCategoryPathDetails(id, categories) {
  return [...categoryAndAncestors(id, categories)].reverse().map(getCategoryDetails);
}

export function getCategoryDetails({
  id,
  name,
  parentId,
  compatibility,
  isActive = true,
  isDeleted = false,
}) {
  return { id, name, parentId, compatibility, isActive, isDeleted };
}

export function isCategoryAvailable(id, categories) {
  let available = true;
  for (const { isActive = true, isDeleted } of categoryAndAncestors(id, categories)) {
    const ownActivation = validateCategoryActivation(isActive);
    available = available && ownActivation && isDeleted !== true;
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

export function validateCategoryEditable(category) {
  if (category?.isDeleted === true) {
    throw new RangeError('Category is in the trash');
  }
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

export function normalizeCategoryName(name) {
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

  if (parent.isDeleted === true) {
    throw new RangeError('Parent category is in the trash');
  }

  if (parent.compatibility !== 'both' && parent.compatibility !== compatibility) {
    throw new RangeError('Category compatibility exceeds parent compatibility');
  }
}

export function hasDuplicateCategoryName({ id, name, parentId }, existingCategories) {
  const nameKey = name.toLowerCase();
  return existingCategories.some(
    (category) =>
      category.id !== id &&
      category.parentId === parentId &&
      category.name.toLowerCase() === nameKey,
  );
}

function validateUniqueCategoryName(category, existingCategories) {
  if (hasDuplicateCategoryName(category, existingCategories)) {
    throw new RangeError('Category name already exists under the same parent');
  }
}

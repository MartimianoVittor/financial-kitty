import {
  canAssignCategory,
  getCategoryDetails,
  getCategoryPathDetails,
  hasDuplicateCategoryName,
  isCategoryAvailable,
  listCategoryDescendants,
  normalizeCategoryId,
  normalizeCategoryName,
  validateCategoryEditable,
} from './category.js';

export function previewCategoryMerge(
  sourceId,
  destinationId,
  categories,
  transactions,
  resolutions,
) {
  return prepareCategoryMerge(sourceId, destinationId, categories, transactions, resolutions)
    .preview;
}

export function mergeCategories(plan, categories, transactions) {
  if (typeof plan.confirmation !== 'string') {
    throw new RangeError('Category merge has unresolved conflicts');
  }

  const { preview, source, movedCategories, affected, targetsByType } = prepareCategoryMerge(
    plan.sourceId,
    plan.destinationId,
    categories,
    transactions,
    plan.resolutions,
  );

  if (preview.confirmation !== plan.confirmation) {
    throw new RangeError('Category merge changed since confirmation');
  }

  return {
    source: Object.freeze({ ...source, isDeleted: true }),
    movedCategories,
    transactions: affected.map((record) =>
      Object.freeze({ ...record, categoryId: targetsByType.get(record.type) }),
    ),
  };
}

function prepareCategoryMerge(sourceId, destinationId, categories, transactions, resolutions = {}) {
  const sourceKey = normalizeCategoryId(sourceId);
  const destinationKey = normalizeCategoryId(destinationId);
  if (sourceKey === destinationKey) {
    throw new RangeError('Merge destination must differ from source');
  }

  const sourceDetails = getCategoryPathDetails(sourceKey, categories);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const source = categoriesById.get(sourceKey);
  validateCategoryEditable(source);
  const descendants = listCategoryDescendants(sourceKey, categories);
  if (descendants.some(({ id }) => id === destinationKey)) {
    throw new RangeError('Merge destination cannot be within the source branch');
  }
  if (!isCategoryAvailable(destinationKey, categories)) {
    throw new RangeError('Merge destination is unavailable');
  }
  const branchIds = new Set([sourceKey, ...descendants.map(({ id }) => id)]);
  const targets = new Map();
  const targetDetails = (id) => {
    if (id === null) {
      return [];
    }
    if (!targets.has(id)) {
      targets.set(id, getCategoryPathDetails(id, categories));
    }
    return targets.get(id);
  };
  const isValidTarget = (id, compatibility) => {
    const category = categoriesById.get(id);
    return (
      !!category && !branchIds.has(id) && canAssignCategory(category, compatibility, categories)
    );
  };

  const affected = transactions.filter((record) => record.categoryId === sourceKey);
  const children = descendants.filter(({ parentId }) => parentId === sourceKey);
  const activeChildren = children.filter(({ isDeleted }) => isDeleted !== true);
  const sourcePath = mergePath(sourceDetails);
  const destinationPath = mergePath(targetDetails(destinationKey));
  const { branches, branchConflicts, movedCategories } = planMergeBranches(
    activeChildren,
    categories,
    destinationKey,
    sourcePath,
    resolutions.branches ?? [],
    isValidTarget,
    targetDetails,
  );
  const { targetsByType, transactionConflicts, entries } = planMergeTransactions(
    affected,
    destinationKey,
    resolutions.transactions ?? [],
    isValidTarget,
    targetDetails,
  );
  const confirmation =
    branchConflicts.length || transactionConflicts.length
      ? null
      : JSON.stringify([
          sourceDetails,
          [...targets].sort(([first], [second]) => first.localeCompare(second)),
          descendants.map(getCategoryDetails).sort(compareMergeIds),
          movedCategories.map(getCategoryDetails).sort(compareMergeIds),
          entries,
        ]);

  return {
    preview: {
      sourceId: sourceKey,
      destinationId: destinationKey,
      sourcePath,
      destinationPath,
      branches,
      branchConflicts,
      transactionConflicts,
      retainedInTrash: children
        .filter(({ isDeleted }) => isDeleted === true)
        .map(({ name }) => `${sourcePath} / ${name}`),
      transactions: entries,
      resolutions,
      confirmation,
    },
    source,
    movedCategories,
    affected,
    targetsByType,
  };
}

function planMergeBranches(
  children,
  categories,
  destinationId,
  sourcePath,
  resolutions,
  isValidTarget,
  targetDetails,
) {
  const choices = new Map(resolutions.map((choice) => [normalizeCategoryId(choice.id), choice]));
  const childIds = new Set(children.map(({ id }) => id));
  if (choices.size !== resolutions.length || [...choices.keys()].some((id) => !childIds.has(id))) {
    throw new RangeError('Invalid or repeated branch resolution');
  }

  const branchConflicts = [];
  const branches = [];
  const candidates = children.map((child) => {
    const choice = choices.get(child.id);
    const parentId = choice?.parentId === undefined ? destinationId : choice.parentId;
    const reasons = [];
    let name = child.name;
    if (choice?.name !== undefined) {
      try {
        name = normalizeCategoryName(choice.name);
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }
        reasons.push('blankName');
      }
    }
    return {
      fromPath: `${sourcePath} / ${child.name}`,
      category: Object.freeze({
        ...child,
        name,
        parentId: parentId === null ? null : normalizeCategoryId(parentId),
      }),
      reasons,
    };
  });
  const movedCategories = candidates.map(({ category }) => category);
  const finalCategories = [...categories.filter(({ id }) => !childIds.has(id)), ...movedCategories];
  for (const { fromPath, category, reasons } of candidates) {
    const { id, name, parentId, compatibility } = category;
    if (parentId !== null && !isValidTarget(parentId, compatibility)) {
      reasons.push('invalidParent');
    }
    if (hasDuplicateCategoryName(category, finalCategories)) {
      reasons.push('reservedName');
    }
    if (reasons.length > 0) {
      branchConflicts.push({ id, fromPath, compatibility, reasons });
    } else {
      branches.push({ fromPath, toPath: mergePath([...targetDetails(parentId), { name }]) });
    }
  }
  return { branches, branchConflicts, movedCategories };
}

function planMergeTransactions(records, destinationId, resolutions, isValidTarget, targetDetails) {
  const counts = new Map();
  for (const { type } of records) {
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const choices = new Map(
    resolutions.map(({ type, destinationId: id }) => [type, normalizeCategoryId(id)]),
  );
  if (
    choices.size !== resolutions.length ||
    [...choices.keys()].some((type) => !counts.has(type) || isValidTarget(destinationId, type))
  ) {
    throw new RangeError('Invalid or repeated transaction resolution');
  }

  const targetsByType = new Map();
  const transactionConflicts = [];
  for (const [type, count] of counts) {
    const targetId = choices.get(type) ?? destinationId;
    if (isValidTarget(targetId, type)) {
      targetsByType.set(type, targetId);
    } else {
      transactionConflicts.push({ type, count });
    }
  }
  const entries = records
    .map(({ id, description, competenceDate, type }) => {
      const targetId = targetsByType.get(type);
      return {
        id,
        description,
        competenceDate,
        type,
        destinationId: targetId,
        destinationPath: targetId ? mergePath(targetDetails(targetId)) : null,
      };
    })
    .sort(compareMergeIds);
  return { targetsByType, transactionConflicts, entries };
}

function compareMergeIds(first, second) {
  return first.id.localeCompare(second.id);
}

function mergePath(details) {
  return details.map(({ name }) => name).join(' / ');
}

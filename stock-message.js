'use strict';

function waClean(value) {
  return String(value || '').replace(/[*_~`]/g, '').trim();
}

function buildCategoryIndex(groups, cats) {
  const rankById = new Map();
  const catById = new Map();
  let rank = 0;

  for (const cat of cats || []) {
    catById.set(cat.id, cat);
  }

  for (const groupId of Object.keys(groups || {})) {
    for (const cat of cats || []) {
      if (cat.group === groupId) {
        rankById.set(cat.id, rank++);
      }
    }
  }

  return { rankById, catById };
}

function sortStockEntriesForMessage(entries, groups, cats, unitTextFn) {
  const { rankById, catById } = buildCategoryIndex(groups, cats);

  return (entries || [])
    .map((entry) => {
      const item = entry.item || entry;
      const cat = catById.get(item.cat) || null;
      const group = cat && groups ? groups[cat.group] : null;
      const catRank = cat && rankById.has(cat.id) ? rankById.get(cat.id) : Infinity;
      const qty =
        typeof entry.qty === 'number' && Number.isFinite(entry.qty) && entry.qty > 0
          ? entry.qty
          : null;
      const unitLabel =
        qty != null
          ? typeof unitTextFn === 'function'
            ? unitTextFn(qty, item.unit)
            : item.unit || ''
          : '';

      return {
        name: item.name || '',
        note: entry.note || '',
        qty,
        unitLabel,
        catId: cat ? cat.id : '__other__',
        category: cat ? cat.name : 'Other',
        group: group ? group.name : '',
        packSize: item.packSize || '',
        _rank: catRank,
      };
    })
    .sort((a, b) => {
      if (a._rank !== b._rank) return a._rank - b._rank;
      const catCmp = a.category.localeCompare(b.category);
      if (catCmp !== 0) return catCmp;
      return a.name.localeCompare(b.name);
    })
    .map(({ _rank, ...rest }) => rest);
}

function getSectionCollisionMaps(list, allNameCounts) {
  const groupsByCatName = new Map();

  for (const entry of list) {
    const catKey = waClean(entry.category || 'Other').toLowerCase();
    const groupKey = waClean(entry.group).toLowerCase();
    if (!groupsByCatName.has(catKey)) groupsByCatName.set(catKey, new Set());
    groupsByCatName.get(catKey).add(groupKey);
  }

  return { groupsByCatName, nameCounts: allNameCounts };
}

function getAllNameCounts(entries) {
  const nameCounts = new Map();
  for (const entry of entries) {
    const itemNameKey = waClean(entry.name).toLowerCase();
    nameCounts.set(itemNameKey, (nameCounts.get(itemNameKey) || 0) + 1);
  }
  return nameCounts;
}

function formatStockSection(title, list, allNameCounts, includeQty) {
  const { groupsByCatName, nameCounts } = getSectionCollisionMaps(list, allNameCounts);
  let text = `*${title} (${list.length})*\n`;
  let lastHeader = null;

  list.forEach((entry, index) => {
    const catLabel = waClean(entry.category || 'Other') || 'Other';
    const groupSet = groupsByCatName.get(catLabel.toLowerCase());
    const groupName = waClean(entry.group);
    const headerLabel =
      groupSet && groupSet.size > 1 && groupName
        ? `${groupName} / ${catLabel}`
        : catLabel;
    const headerUpper = headerLabel.toUpperCase();

    if (headerUpper !== lastHeader) {
      text += `\n*${headerUpper}*\n`;
      lastHeader = headerUpper;
    }

    const cleanName = waClean(entry.name);
    const hasQty =
      includeQty &&
      typeof entry.qty === 'number' &&
      Number.isFinite(entry.qty) &&
      entry.qty > 0;
    const cleanUnit = hasQty ? waClean(entry.unitLabel) : '';
    const qtySuffix = hasQty
      ? ` — *${entry.qty}${cleanUnit ? ' ' + cleanUnit : ''} left*`
      : '';
    text += `${index + 1}. ${cleanName}${qtySuffix}\n`;

    const cleanPack = waClean(entry.packSize);
    if ((nameCounts.get(cleanName.toLowerCase()) || 0) > 1 && cleanPack) {
      text += `   Size / pack: ${cleanPack}\n`;
    }

    const cleanNote = waClean(entry.note);
    if (cleanNote) {
      text += `   Note: ${cleanNote}\n`;
    }
  });

  return text;
}

function formatStockMessage(options) {
  const opts = options || {};
  const out = Array.isArray(opts.out) ? opts.out : [];
  const low = Array.isArray(opts.low) ? opts.low : [];
  const venue = waClean(opts.name) || 'Barline';
  const preparedBy = waClean(opts.by);

  let text = `*${venue} | 86 / 85*\n\nDate: ${opts.date || ''}\n`;
  if (preparedBy) {
    text += `Prepared by: ${preparedBy}\n`;
  }

  const summaryParts = [];
  if (out.length) summaryParts.push(`86 Out: ${out.length}`);
  if (low.length) summaryParts.push(`85 Low: ${low.length}`);
  if (summaryParts.length) {
    text += `${summaryParts.join(' · ')}\n`;
  }

  const allNameCounts = getAllNameCounts(out.concat(low));

  if (out.length) {
    text += `\n${formatStockSection('86 — OUT', out, allNameCounts, false)}`;
  }

  if (out.length && low.length) {
    text += '\n──────────\n';
  }

  if (low.length) {
    text += `\n${formatStockSection('85 — RUNNING LOW', low, allNameCounts, true)}`;
  }

  return text.trimEnd();
}

globalThis.sortStockEntriesForMessage = sortStockEntriesForMessage;
globalThis.formatStockMessage = formatStockMessage;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { sortStockEntriesForMessage, formatStockMessage, waClean };
}

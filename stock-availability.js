'use strict';

function stockNormText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildCategoryCollisionSet(cats) {
  const groupsByName = new Map();
  for (const c of cats || []) {
    const key = stockNormText(c && c.name);
    if (!key) continue;
    if (!groupsByName.has(key)) groupsByName.set(key, new Set());
    groupsByName.get(key).add(String(c.group || ''));
  }
  const collisions = new Set();
  for (const [key, groupSet] of groupsByName.entries()) {
    if (groupSet.size > 1) collisions.add(key);
  }
  return collisions;
}

function formatStockItemMeta(item, groups, cats, collisionSet) {
  const list = cats || [];
  const c = list.find((x) => x && x.id === item.cat) || null;
  const category = c && c.name ? String(c.name).trim() : '';
  const groupObj = groups && item && groups[item.group];
  const section = groupObj && groupObj.name ? String(groupObj.name).trim() : '';
  const packSize = item && item.packSize ? String(item.packSize).trim() : '';
  const collisions = collisionSet || buildCategoryCollisionSet(list);
  const hasCollision = category && collisions.has(stockNormText(category));
  const base = hasCollision && section ? `${section} · ${category}` : (category || section);
  const label = [base, packSize].filter(Boolean).join(' · ');
  return { category, section, packSize, label };
}

function filterStockSearchItems(items, query, groups, cats, limit = 20) {
  const q = stockNormText(query);
  if (!q) return [];
  const tokens = q.split(' ').filter(Boolean);
  if (!tokens.length) return [];

  const catById = new Map((cats || []).map((c) => [c.id, c]));
  const scored = [];

  for (const item of items || []) {
    const c = catById.get(item.cat);
    const catName = c && c.name ? c.name : '';
    const groupName = groups && groups[item.group] ? groups[item.group].name : '';
    const nameNorm = stockNormText(item.name);
    const nameArNorm = stockNormText(`${item.name || ''} ${item.ar || ''}`);
    const fullNorm = stockNormText(`${item.name || ''} ${item.ar || ''} ${catName} ${groupName} ${item.packSize || ''}`);

    if (!tokens.every((t) => fullNorm.includes(t))) continue;

    let rank = 4;
    if (nameNorm === q) rank = 0;
    else if (nameNorm.startsWith(q)) rank = 1;
    else if (nameNorm.includes(q)) rank = 2;
    else if (tokens.every((t) => nameArNorm.includes(t))) rank = 3;

    scored.push({ item, rank, catName });
  }

  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.item.name.localeCompare(b.item.name) ||
      a.catName.localeCompare(b.catName)
  );

  return scored.slice(0, limit).map((x) => x.item);
}

function getStockQuickChips(unit, isDecimalFn) {
  return typeof isDecimalFn === 'function' && isDecimalFn(unit) ? [0.5, 1, 2] : [1, 2, 3, 4, 5];
}

function getStockQtyStep(unit, isDecimalFn) {
  return typeof isDecimalFn === 'function' && isDecimalFn(unit) ? 0.5 : 1;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function parseStockRemainingQty(raw, unit, isDecimalFn, max = 999) {
  const trimmed = String(raw == null ? '' : raw).trim().replace(',', '.');
  if (!trimmed) return { ok: true, kind: 'empty', qty: null };

  const decimal = typeof isDecimalFn === 'function' && isDecimalFn(unit);
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return {
      ok: false,
      error: `Enter ${decimal ? 'a number' : 'a whole number'} from 1 to ${max}.`,
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > max) {
    return {
      ok: false,
      error: `Enter ${decimal ? 'a number' : 'a whole number'} up to ${max}.`,
    };
  }
  if (parsed === 0) return { ok: true, kind: 'zero', qty: 0 };
  if (!decimal && !Number.isInteger(parsed)) {
    return { ok: false, error: 'Use a whole number for this unit.' };
  }

  const qty = decimal ? round2(parsed) : parsed;
  if (qty <= 0) return { ok: true, kind: 'zero', qty: 0 };
  return { ok: true, kind: 'value', qty };
}

function stepStockRemainingQty(currentQty, delta, unit, isDecimalFn, max = 999) {
  const step = getStockQtyStep(unit, isDecimalFn);
  if (currentQty == null) {
    if (delta > 0) return { kind: 'value', qty: Math.min(max, step) };
    return { kind: 'empty', qty: null };
  }
  const next = round2(currentQty + delta * step);
  if (next <= 0) return { kind: 'zero', qty: 0 };
  return { kind: 'value', qty: Math.min(max, next) };
}

function sanitizeAvailabilityQty(rawQty, status, itemUnit, isDecimalFn, max = 999) {
  if (status !== '85') return null;
  if (typeof rawQty !== 'number' || !Number.isFinite(rawQty)) return null;
  if (rawQty <= 0 || rawQty > max) return null;
  if (Math.abs(rawQty * 100 - Math.round(rawQty * 100)) >= 0.00001) return null;
  const decimal = typeof isDecimalFn === 'function' && isDecimalFn(itemUnit);
  if (!decimal && !Number.isInteger(rawQty)) return null;
  return decimal ? round2(rawQty) : rawQty;
}

function formatRemainingLabel(qty, unit, unitTextFn) {
  if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0) return '';
  const unitLabel = typeof unitTextFn === 'function' ? unitTextFn(qty, unit) : (unit || '');
  return `${qty}${unitLabel ? ' ' + unitLabel : ''} left`.trim();
}

globalThis.stockNormText = stockNormText;
globalThis.buildCategoryCollisionSet = buildCategoryCollisionSet;
globalThis.formatStockItemMeta = formatStockItemMeta;
globalThis.filterStockSearchItems = filterStockSearchItems;
globalThis.getStockQuickChips = getStockQuickChips;
globalThis.getStockQtyStep = getStockQtyStep;
globalThis.parseStockRemainingQty = parseStockRemainingQty;
globalThis.stepStockRemainingQty = stepStockRemainingQty;
globalThis.sanitizeAvailabilityQty = sanitizeAvailabilityQty;
globalThis.formatRemainingLabel = formatRemainingLabel;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    stockNormText,
    buildCategoryCollisionSet,
    formatStockItemMeta,
    filterStockSearchItems,
    getStockQuickChips,
    getStockQtyStep,
    parseStockRemainingQty,
    stepStockRemainingQty,
    sanitizeAvailabilityQty,
    formatRemainingLabel,
  };
}

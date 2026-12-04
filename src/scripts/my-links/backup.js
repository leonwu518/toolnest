/**
 * My Links 备份 / 恢复 / 导出（纯逻辑）
 * 导入一律「先预览后确认」，绝不静默覆盖；重复按规范化 URL 判定。
 */
import { stringifyCSV } from '../logic/csv.js';
import { createLink } from './db.js';
import { dedupeKey, parseUrl } from './normalize-url.js';
import { exportPublicResources } from '../../data/my-links/public-fields.js';

export const BACKUP_VERSION = 1;

export function createBackup({ links = [], categories = [], tags = [] } = {}) {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    categories: JSON.parse(JSON.stringify(categories)),
    tags: JSON.parse(JSON.stringify(tags)),
    links: JSON.parse(JSON.stringify(links)),
  };
}

/** 解析并校验备份文件；格式错误时抛出可读错误 */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(String(text ?? '')); } catch { throw new Error('INVALID_JSON'); }
  if (!data || typeof data !== 'object' || !Array.isArray(data.links)) throw new Error('NOT_A_BACKUP');
  const version = Number(data.version) || 0;
  if (version > BACKUP_VERSION) throw new Error('NEWER_VERSION');
  return {
    version,
    exportedAt: String(data.exportedAt || ''),
    categories: Array.isArray(data.categories) ? data.categories : [],
    tags: Array.isArray(data.tags) ? data.tags : [],
    links: data.links,
  };
}

/** 生成导入预览：去重、校验、给出可导入记录 */
export function previewImport(current = [], incoming = {}) {
  const seen = new Set();
  for (const link of current) {
    const key = dedupeKey(link.url);
    if (key) seen.add(key);
  }
  const toImport = [];
  const errors = [];
  let duplicates = 0;

  for (const raw of incoming.links || []) {
    const parsed = parseUrl(raw?.url);
    if (!parsed) { errors.push({ name: raw?.name || '', url: raw?.url || '' }); continue; }
    const key = dedupeKey(parsed.normalized);
    if (seen.has(key)) { duplicates += 1; continue; }
    seen.add(key);
    toImport.push(createLink({ ...raw, url: parsed.normalized }));
  }

  return {
    links: toImport,
    categories: Array.isArray(incoming.categories) ? incoming.categories : [],
    tags: Array.isArray(incoming.tags) ? incoming.tags : [],
    duplicates,
    errors,
  };
}

/** 确认导入：合并分类/标签，追加去重后的收藏 */
export function mergeBackup(current = {}, preview = {}) {
  const byId = (list) => new Map((list || []).filter((x) => x && x.id).map((x) => [x.id, x]));
  const categories = byId(current.categories);
  const tags = byId(current.tags);
  for (const c of preview.categories || []) if (c?.id && !categories.has(c.id)) categories.set(c.id, c);
  for (const t of preview.tags || []) if (t?.id && !tags.has(t.id)) tags.set(t.id, t);
  const links = [...(current.links || []), ...(preview.links || [])];
  return { links, categories: [...categories.values()], tags: [...tags.values()] };
}

const CSV_COLUMNS = [
  ['Name', (l) => l.name],
  ['URL', (l) => l.url],
  ['Domain', (l) => l.domain],
  ['Category', (l, c) => c[l.categoryId]?.name || ''],
  ['Subcategory', (l, c, t) => (c[l.categoryId]?.subcategories || []).find((s) => s.id === l.subCategoryId)?.name || ''],
  ['Tags', (l, c, t) => (l.tags || []).map((id) => t[id] || id).join('; ')],
  ['Rating', (l) => l.rating || 0],
  ['Favorite', (l) => (l.isFavorite ? 'yes' : 'no')],
  ['Visited', (l) => (l.isVisited ? 'yes' : 'no')],
  ['Visit Count', (l) => l.visitCount || 0],
  ['Created At', (l) => (l.createdAt ? new Date(l.createdAt).toISOString().slice(0, 10) : '')],
  ['Public Candidate', (l) => (l.isPublicCandidate ? 'yes' : 'no')],
  ['Notes', (l) => l.personalNotes],
];

export function linksToCSV(links = [], categories = [], tags = []) {
  const cmap = Object.fromEntries(categories.map((c) => [c.id, c]));
  const tmap = Object.fromEntries(tags.map((t) => [t.id, t.name]));
  const rows = [CSV_COLUMNS.map(([title]) => title)];
  for (const l of links) rows.push(CSV_COLUMNS.map(([, get]) => get(l, cmap, tmap)));
  return stringifyCSV(rows, ',', { bom: true });
}

/** 公开候选导出：白名单字段，私人数据不进入结果 */
export function publicExportJson(links = [], categories = []) {
  const cmap = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const resources = exportPublicResources(links, cmap);
  return JSON.stringify({
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    count: resources.length,
    resources,
  }, null, 2);
}

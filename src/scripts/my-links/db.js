/**
 * My Links 的 IndexedDB 封装
 *
 * 只有收藏/分类/标签进 IndexedDB；localStorage 只放轻量偏好。
 * 数据库结构带版本号，onupgradeneeded 里按版本补建 store 与索引，
 * 以后加字段不必清空用户数据。
 */
import { defaultCategories, defaultTags } from '../../data/my-links/defaults.js';
import { parseUrl, suggestName } from './normalize-url.js';

const DB_NAME = 'toolwild-my-links';
const DB_VERSION = 1;
const STORES = ['links', 'categories', 'tags', 'meta'];

let openPromise = null;

export function isSupported() {
  return typeof indexedDB !== 'undefined';
}

export function openDB() {
  if (!isSupported()) return Promise.reject(new Error('INDEXEDDB_UNAVAILABLE'));
  if (openPromise) return openPromise;
  openPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;
      if (event.oldVersion < 1) {
        const links = db.createObjectStore('links', { keyPath: 'id' });
        links.createIndex('domain', 'domain', { unique: false });
        links.createIndex('categoryId', 'categoryId', { unique: false });
        links.createIndex('createdAt', 'createdAt', { unique: false });
        links.createIndex('isFavorite', 'isFavorite', { unique: false });
        links.createIndex('isPublicCandidate', 'isPublicCandidate', { unique: false });
        db.createObjectStore('categories', { keyPath: 'id' });
        db.createObjectStore('tags', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      /* 未来版本在这里按 oldVersion 递增补索引 / 补字段，不要删已有 store */
      void tx;
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); openPromise = null; };
      resolve(req.result);
    };
    req.onerror = () => { openPromise = null; reject(req.error || new Error('DB_OPEN_FAILED')); };
    req.onblocked = () => { openPromise = null; reject(new Error('DB_BLOCKED')); };
  });
  return openPromise;
}

const request = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error || new Error('DB_REQUEST_FAILED'));
});

const finished = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error || new Error('DB_TX_FAILED'));
  tx.onabort = () => reject(tx.error || new Error('DB_TX_ABORTED'));
});

export function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** 由表单/导入数据构造一条完整收藏记录，缺字段自动补默认值 */
export function createLink(input = {}) {
  const parsed = parseUrl(input.url || '');
  const now = Date.now();
  const tags = Array.isArray(input.tags)
    ? [...new Set(input.tags.map((t) => String(t)).filter(Boolean))]
    : [];
  return {
    id: input.id || newId(),
    name: String(input.name || suggestName(input.url || '') || 'Untitled').slice(0, 200),
    url: parsed?.normalized || String(input.url || '').trim(),
    domain: parsed?.domain || '',
    /* 允许书签自带的 data:image base64 图标（可达数百 KB），由 favicon.js 白名单校验 */
    favicon: String(input.favicon || '').slice(0, 350000),
    description: String(input.description || '').slice(0, 2000),
    descriptionZh: String(input.descriptionZh || '').slice(0, 2000),
    categoryId: String(input.categoryId || ''),
    subCategoryId: String(input.subCategoryId || ''),
    tags,
    personalNotes: String(input.personalNotes || '').slice(0, 10000),
    rating: clamp(Math.round(Number(input.rating) || 0), 0, 5),
    isFavorite: Boolean(input.isFavorite),
    isVisited: Boolean(input.isVisited),
    visitCount: Math.max(0, Number(input.visitCount) || 0),
    createdAt: Number(input.createdAt) || now,
    updatedAt: Number(input.updatedAt) || now,
    lastVisitedAt: Number(input.lastVisitedAt) || 0,
    status: input.status === 'archived' ? 'archived' : 'active',
    isPublicCandidate: Boolean(input.isPublicCandidate),
    /* 公开候选专用字段；只在用户显式标记后才有意义 */
    slug: String(input.slug || ''),
    ageGroup: Array.isArray(input.ageGroup) ? input.ageGroup : (input.ageGroup ? [String(input.ageGroup)] : []),
    languages: Array.isArray(input.languages) ? input.languages : (input.languages ? [String(input.languages)] : []),
    pricing: String(input.pricing || ''),
    registration: String(input.registration || ''),
    ads: String(input.ads || ''),
    pros: Array.isArray(input.pros) ? input.pros : [],
    cons: Array.isArray(input.cons) ? input.cons : [],
    parentNote: String(input.parentNote || ''),
    lastVerified: String(input.lastVerified || ''),
  };
}

/** 首次打开时写入默认分类与标签；已有数据绝不覆盖 */
export async function ensureDefaults(db) {
  const tx = db.transaction(['categories', 'tags', 'meta'], 'readwrite');
  const catStore = tx.objectStore('categories');
  const tagStore = tx.objectStore('tags');
  const metaStore = tx.objectStore('meta');
  const seeded = await request(metaStore.get('seeded'));
  if (!seeded) {
    for (const c of defaultCategories()) catStore.put(c);
    for (const t of defaultTags()) tagStore.put(t);
    metaStore.put({ key: 'seeded', value: true, at: Date.now() });
  }
  await finished(tx);
}

export const getAll = async (db, store) => request(db.transaction(store, 'readonly').objectStore(store).getAll());
export const getOne = async (db, store, key) => request(db.transaction(store, 'readonly').objectStore(store).get(key));

export async function putOne(db, store, value) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await finished(tx);
  return value;
}

export async function removeOne(db, store, key) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await finished(tx);
}

export async function bulkPut(db, store, values) {
  if (!values?.length) return 0;
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  await finished(tx);
  return values.length;
}

/** 读取全部业务数据，供渲染与备份使用 */
export async function loadAll(db) {
  const [links, categories, tags] = await Promise.all([
    getAll(db, 'links'), getAll(db, 'categories'), getAll(db, 'tags'),
  ]);
  categories.sort((a, b) => (a.order || 0) - (b.order || 0));
  tags.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  links.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { links, categories, tags };
}

/** 清空业务数据并重新播种；只用于「恢复备份 = 覆盖」场景 */
export async function resetAll(db) {
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) tx.objectStore(s).clear();
  await finished(tx);
  await ensureDefaults(db);
}

/** 记录一次真实访问 —— 只由「打开网站」按钮调用 */
export async function recordVisit(db, link) {
  const updated = {
    ...link,
    isVisited: true,
    visitCount: Math.max(0, Number(link.visitCount) || 0) + 1,
    lastVisitedAt: Date.now(),
    updatedAt: Date.now(),
  };
  await putOne(db, 'links', updated);
  return updated;
}

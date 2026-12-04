/**
 * 公开候选字段白名单（第六阶段）
 *
 * 私人收藏 → 公开导航是「显式导出」而不是「同步」：
 * 只有这一个函数能把 IndexedDB 记录转成公开可发布对象，
 * 并且只输出下面列出的字段。personalNotes / rating / visitCount /
 * lastVisitedAt / 私人标签 / isFavorite 等一律不进入导出结果。
 */

export const PUBLIC_FIELDS = [
  'name', 'slug', 'url', 'category', 'description', 'descriptionZh',
  'ageGroup', 'languages', 'pricing', 'registration', 'ads',
  'pros', 'cons', 'parentNote', 'lastVerified', 'status',
];

/** 绝对不允许出现在公开导出里的字段，用于测试与自检 */
export const PRIVATE_FIELDS = [
  'personalNotes', 'rating', 'visitCount', 'lastVisitedAt', 'isFavorite',
  'isVisited', 'tags', 'notes', 'id', 'categoryId', 'subCategoryId',
  'favicon', 'domain', 'createdAt', 'updatedAt',
];

/* 私人模型的 status（active/archived）不是公开审核状态，不能直接带出去 */
const PUBLIC_STATUSES = new Set(['review', 'draft', 'publish', 'published']);

/** 把一条私人收藏映射为公开候选。category id 做显式映射，不自动沿用私人分类。 */
export function toPublicResource(link, categoryMap = {}) {
  const out = {};
  const ARRAY_FIELDS = new Set(['ageGroup', 'languages', 'pros', 'cons']);
  for (const field of PUBLIC_FIELDS) {
    let value = link[field];
    if (value === undefined || value === null || value === '') continue;
    if (field === 'status' && !PUBLIC_STATUSES.has(String(value))) continue;
    /* 数组字段只保留字符串元素，防止注入对象/函数进入公开 JSON。
     * 干净数据保持原引用，避免改变既有行为；仅发现脏元素时才重建数组。 */
    if (ARRAY_FIELDS.has(field) && Array.isArray(value)) {
      if (value.some((v) => typeof v !== 'string')) value = value.filter((v) => typeof v === 'string');
    }
    out[field] = value;
  }
  if (!out.slug && link.name) {
    out.slug = String(link.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  if (link.categoryId && categoryMap[link.categoryId]) out.category = categoryMap[link.categoryId];
  if (!out.status) out.status = 'review';
  if (!out.lastVerified) out.lastVerified = new Date().toISOString().slice(0, 10);
  return out;
}

/** 批量导出，只保留 isPublicCandidate 为真且未归档的记录（归档内容不应被误发布） */
export function exportPublicResources(links = [], categoryMap = {}) {
  return links
    .filter((l) => l && l.isPublicCandidate === true && l.status !== 'archived')
    .map((l) => toPublicResource(l, categoryMap));
}

/**
 * My Links 搜索 / 筛选 / 排序（纯函数）
 * 搜索覆盖六字段：名称、网址、域名、简介、个人备注、标签。
 * 多个词之间是 AND，词与词可落在不同字段上。
 */

export const SORTS = [
  { id: 'recent', labelKey: 'sortRecent' },
  { id: 'visited', labelKey: 'sortVisited' },
  { id: 'az', labelKey: 'sortAz' },
  { id: 'rated', labelKey: 'sortRated' },
  { id: 'mostVisited', labelKey: 'sortMostVisited' },
  { id: 'featured', labelKey: 'sortFeatured' },
];

const haystack = (link) => [
  link.name, link.url, link.domain, link.description, link.personalNotes,
  ...(Array.isArray(link.tags) ? link.tags : []),
].filter(Boolean).join(' ').toLowerCase();

export function matchesQuery(link, query) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const text = haystack(link);
  return terms.every((term) => text.includes(term));
}

const hasTag = (link, id) => Array.isArray(link.tags) && link.tags.includes(id);
const noRegistration = (link) => hasTag(link, 'no-registration')
  || /^(none|no|not required|no registration|无需注册)$/i.test(String(link.registration || '').trim());

/** 多维筛选，条件之间取交集；空值表示该维度不筛选 */
export function filterLinks(links = [], options = {}) {
  const o = options;
  return links.filter((link) => {
    if (!matchesQuery(link, o.query)) return false;
    if (o.categoryId && link.categoryId !== o.categoryId) return false;
    if (o.subCategoryId && link.subCategoryId !== o.subCategoryId) return false;
    if (o.tagId && !hasTag(link, o.tagId)) return false;
    if (o.minRating > 0 && Number(link.rating || 0) < o.minRating) return false;
    if (o.dateFrom && Number(link.createdAt || 0) < Number(o.dateFrom)) return false;
    if (o.status && link.status !== o.status) return false;
    if (o.favoritesOnly && !link.isFavorite) return false;
    if (o.visitedOnly && !link.isVisited) return false;
    if (o.frequentOnly && (Number(link.visitCount) || 0) < 3) return false;
    if (o.freeOnly && !hasTag(link, 'free') && !/^free$/i.test(String(link.pricing || '').trim())) return false;
    if (o.chineseOnly && !hasTag(link, 'chinese-supported')) return false;
    if (o.noRegistrationOnly && !noRegistration(link)) return false;
    return true;
  });
}

export function sortLinks(links = [], sort = 'recent') {
  const list = [...links];
  switch (sort) {
    case 'visited':
      return list.sort((a, b) => (b.lastVisitedAt || 0) - (a.lastVisitedAt || 0));
    case 'mostVisited':
      return list.sort((a, b) => (b.visitCount || 0) - (a.visitCount || 0));
    case 'rated':
      return list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.createdAt || 0) - (a.createdAt || 0));
    case 'az':
      return list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base', numeric: true }));
    case 'featured':
      return list.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || (b.createdAt || 0) - (a.createdAt || 0));
    case 'recent':
    default:
      return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
}

export function computeStats(links = []) {
  const total = links.length;
  const favorite = links.filter((l) => l.isFavorite).length;
  const visited = links.filter((l) => l.isVisited).length;
  const review = links.filter((l) => hasTag(l, 'to-review')).length;
  const frequent = links.filter((l) => (l.visitCount || 0) >= 3).length;
  return { total, favorite, visited, review, frequent };
}

/** 按分类统计，供分类卡片显示数量 */
export function countByCategory(links = []) {
  const counts = {};
  for (const l of links) {
    const key = l.categoryId || '_uncategorized';
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

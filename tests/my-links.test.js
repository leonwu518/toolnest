/* My Links 纯逻辑单元测试：URL 规范化、书签解析、筛选排序、备份与字段白名单 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseUrl, normalizeUrl, dedupeKey, isValidUrl, domainFromUrl, suggestName } from '../src/scripts/my-links/normalize-url.js';
import { parseBookmarksHtml, decodeEntities, mapFolderToCategory } from '../src/scripts/my-links/bookmarks.js';
import { filterLinks, sortLinks, computeStats, countByCategory, matchesQuery } from '../src/scripts/my-links/search.js';
import { createBackup, parseBackup, previewImport, mergeBackup, linksToCSV, publicExportJson } from '../src/scripts/my-links/backup.js';
import { createLink } from '../src/scripts/my-links/db.js';
import { CATEGORIES, TAGS, defaultCategories, defaultTags } from '../src/data/my-links/defaults.js';
import { PUBLIC_FIELDS, PRIVATE_FIELDS, toPublicResource, exportPublicResources } from '../src/data/my-links/public-fields.js';

/* ---------- URL ---------- */
test('URL 规范化：去 www、默认端口、尾斜杠、片段与跟踪参数', () => {
  const p = parseUrl('HTTP://www.Example.com.:80/a/b/?utm_source=x&b=2&a=1#top');
  assert.ok(p);
  assert.equal(p.domain, 'example.com');
  assert.equal(p.pathname, '/a/b');
  assert.equal(p.search, '?a=1&b=2');
  assert.equal(p.normalized, 'http://example.com/a/b?a=1&b=2');
});

test('URL 规范化：缺协议时按域名补全，非法输入返回 null', () => {
  assert.equal(normalizeUrl('example.com/path'), 'https://example.com/path');
  assert.equal(parseUrl('javascript:alert(1)'), null);
  assert.equal(parseUrl('data:text/html,x'), null);
  assert.equal(parseUrl('localhost:8080'), null);
  assert.equal(isValidUrl('https://a.co'), true);
});

test('去重键忽略协议、www 与跟踪参数', () => {
  const a = dedupeKey('https://www.khanacademy.org/math/?utm_source=google');
  const b = dedupeKey('http://khanacademy.org/math');
  assert.equal(a, b);
  assert.equal(a, 'khanacademy.org/math');
  assert.notEqual(dedupeKey('https://a.com/x'), dedupeKey('https://a.com/y'));
});

test('域名与建议名称', () => {
  assert.equal(domainFromUrl('https://www.desmos.com/calculator'), 'desmos.com');
  assert.equal(suggestName('https://www.desmos.com/calculator'), 'Desmos');
});

/* ---------- 书签 ---------- */
test('书签解析：还原文件夹路径与 HTML 实体', () => {
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
<DT><H3>AI &amp; Technology</H3>
<DL><p>
<DT><A HREF="https://a.example/chat" ADD_DATE="1700000000">A &amp; B</A>
<DT><H3>AI Chat</H3>
<DL><p>
<DT><A HREF="https://b.example/">Nested</A>
</DL><p>
</DL><p>
<DT><H3>Education</H3>
<DL><p>
<DT><A HREF="https://c.example">C</A>
</DL><p>
</DL><p>`;
  const rows = parseBookmarksHtml(html);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.folder), ['AI & Technology', 'AI Chat', 'Education']);
  assert.equal(rows[0].name, 'A & B');
  assert.equal(rows[0].addedAt, 1700000000000);
  assert.equal(rows[1].url, 'https://b.example/');
});

test('实体解码支持数值与命名实体', () => {
  assert.equal(decodeEntities('&lt;b&gt;&nbsp;&#39;&quot;&amp;'), '<b> \'"&');
  assert.equal(decodeEntities('&#x4e2d;&#25991;'), '中文');
  assert.equal(decodeEntities('&unknown;'), '&unknown;');
});

test('文件夹名映射到分类', () => {
  assert.equal(mapFolderToCategory('AI & Technology', CATEGORIES), 'ai-technology');
  assert.equal(mapFolderToCategory('Unknown folder', CATEGORIES), '');
});

/* ---------- 搜索 / 筛选 / 排序 ---------- */
const links = [
  createLink({ name: 'Khan Academy', url: 'https://khanacademy.org', categoryId: 'education-learning', tags: ['free', 'chinese-supported'], rating: 5, isFavorite: true, visitCount: 9, createdAt: 1000, lastVisitedAt: 5000 }),
  createLink({ name: 'ChatGPT', url: 'https://chat.openai.com', categoryId: 'ai-technology', tags: ['ai'], rating: 4, createdAt: 2000 }),
  createLink({ name: 'Private Notes', url: 'https://note.example', personalNotes: 'secret token', tags: ['to-review'], rating: 2, createdAt: 3000 }),
];

test('六字段搜索：名称、域名、备注与标签', () => {
  assert.equal(matchesQuery(links[0], 'khan'), true);
  assert.equal(matchesQuery(links[0], 'khanacademy.org'), true);
  assert.equal(matchesQuery(links[2], 'secret token'), true);
  assert.equal(matchesQuery(links[1], 'free'), false);
  assert.equal(filterLinks(links, { query: 'ai' }).length, 1);
});

test('多维筛选取交集：分类 / 标签 / 评分 / 免费 / 星标 / 日期', () => {
  assert.equal(filterLinks(links, { categoryId: 'ai-technology' }).length, 1);
  assert.equal(filterLinks(links, { tagId: 'free' }).length, 1);
  assert.equal(filterLinks(links, { minRating: 4 }).length, 2);
  assert.equal(filterLinks(links, { freeOnly: true }).length, 1);
  assert.equal(filterLinks(links, { chineseOnly: true }).length, 1);
  assert.equal(filterLinks(links, { favoritesOnly: true }).length, 1);
  assert.equal(filterLinks(links, { frequentOnly: true }).length, 1);
  assert.equal(filterLinks(links, { dateFrom: 2000 }).length, 2);
  assert.equal(filterLinks(links, { categoryId: 'ai-technology', freeOnly: true }).length, 0);
});

test('五种排序', () => {
  assert.deepEqual(sortLinks(links, 'recent').map((l) => l.name), ['Private Notes', 'ChatGPT', 'Khan Academy']);
  assert.equal(sortLinks(links, 'az')[0].name, 'ChatGPT');
  assert.equal(sortLinks(links, 'rated')[0].name, 'Khan Academy');
  assert.equal(sortLinks(links, 'mostVisited')[0].name, 'Khan Academy');
  assert.equal(sortLinks(links, 'featured')[0].name, 'Khan Academy');
  assert.equal(sortLinks(links, 'visited')[0].name, 'Khan Academy');
});

test('统计与分类计数', () => {
  assert.deepEqual(computeStats(links), { total: 3, favorite: 1, visited: 0, review: 1, frequent: 1 });
  assert.deepEqual(countByCategory(links), { _uncategorized: 1, 'ai-technology': 1, 'education-learning': 1 });
});

/* ---------- 备份 ---------- */
test('备份创建与解析：版本、时间与分类标签', () => {
  const backup = createBackup({ links, categories: CATEGORIES, tags: TAGS });
  assert.equal(backup.version, 1);
  assert.ok(backup.exportedAt);
  assert.equal(parseBackup(JSON.stringify(backup)).links.length, 3);
  assert.throws(() => parseBackup('not json'), /INVALID_JSON/);
  assert.throws(() => parseBackup('{"foo":1}'), /NOT_A_BACKUP/);
  assert.throws(() => parseBackup('{"version":99,"links":[]}'), /NEWER_VERSION/);
});

test('导入预览：去重、非法网址与分类合并', () => {
  const preview = previewImport(links, {
    links: [
      { name: 'dup', url: 'http://www.khanacademy.org/?utm_source=x' },
      { name: 'New', url: 'https://new.example' },
      { name: 'bad', url: 'javascript:alert(1)' },
    ],
    categories: [{ id: 'custom', name: 'Custom' }],
    tags: [{ id: 'custom-tag', name: 'Custom' }],
  });
  assert.equal(preview.links.length, 1);
  assert.equal(preview.duplicates, 1);
  assert.equal(preview.errors.length, 1);
  const merged = mergeBackup({ links, categories: CATEGORIES, tags: TAGS }, preview);
  assert.equal(merged.links.length, 4);
  assert.equal(merged.categories.length, CATEGORIES.length + 1);
  assert.equal(merged.tags.length, TAGS.length + 1);
});

test('CSV 导出：BOM、表头、分类名与备注', () => {
  const csv = linksToCSV(links, CATEGORIES, TAGS);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /Name,URL,Domain,Category/);
  assert.match(csv, /Education & Learning/);
  assert.match(csv, /secret token/);
});

/* ---------- 公开字段白名单 ---------- */
test('公开候选字段白名单：剔除全部私人字段', () => {
  const link = createLink({
    name: 'Khan Academy', url: 'https://khanacademy.org', categoryId: 'education-learning',
    description: 'Free courses', personalNotes: 'very private', rating: 5,
    visitCount: 12, lastVisitedAt: 999, isFavorite: true, tags: ['favorite'],
    isPublicCandidate: true, pricing: 'free',
  });
  const pub = toPublicResource(link, { 'education-learning': 'education' });
  for (const field of PUBLIC_FIELDS) {
    if (field === 'status') continue; /* 私人状态不映射为公开审核状态 */
    if (link[field] !== undefined && link[field] !== '') assert.equal(pub[field], link[field]);
  }
  for (const field of PRIVATE_FIELDS) assert.equal(Object.hasOwn(pub, field), false);
  assert.equal(pub.category, 'education');
  assert.equal(pub.slug, 'khan-academy');
  assert.equal(pub.status, 'review');

  const json = publicExportJson([link], CATEGORIES);
  assert.ok(!json.includes('very private'));
  assert.equal(exportPublicResources([createLink({ name: 'X', url: 'https://x.example' })], {}).length, 0);
});

/* ---------- 默认数据 ---------- */
test('默认分类与标签：数量、字段与建议结构一致', () => {
  assert.equal(CATEGORIES.length, 8);
  assert.equal(TAGS.length, 10);
  assert.deepEqual(CATEGORIES.map((c) => c.name), [
    'AI & Technology', 'Education & Learning', 'Productivity & Office', 'Design & Creative',
    'Search & Information', 'Business & E-commerce', 'Life & Hobbies', 'Family & Parenting',
  ]);
  assert.equal(CATEGORIES[0].subcategories.length, 7);
  assert.equal(CATEGORIES[1].subcategories.length, 8);
  assert.equal(CATEGORIES[6].subcategories.length, 6);
  assert.deepEqual(defaultCategories(), CATEGORIES);
  assert.deepEqual(defaultTags(), TAGS);
  defaultCategories()[0].name = 'changed';
  assert.equal(CATEGORIES[0].name, 'AI & Technology');
});

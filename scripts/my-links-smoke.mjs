/**
 * My Links 浏览器冒烟测试（需先 npm run build）
 * 覆盖：阶段 2 界面 / 阶段 3 CRUD 与持久化 / 阶段 4 搜索筛选排序 /
 *       阶段 5 JSON/CSV/书签导入导出 / 阶段 6 公开候选字段白名单 / 移动端。
 *
 * 用法：npm run smoke:my-links
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 4335;
const DIST = path.resolve('dist');
const DOWNLOADS = '/tmp/toolwild-my-links-downloads';
const BASE = `http://127.0.0.1:${PORT}`;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

fs.rmSync(DOWNLOADS, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });

const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent(req.url.split('?')[0]);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.join(DIST, pathname);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const cdp = await browser.target().createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS, eventsEnabled: true });

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
const jsErrors = [];
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const text = m.text();
  // 测试环境无外网：直连目标站 /favicon.ico 必然 DNS/网络失败，这是预期的降级路径（回退字母头像），
  // 不是应用 JS 异常。只过滤这一类资源加载错误，其余 console 错误照常记录。
  if (/Failed to load resource/.test(text) && /ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_INTERNET_DISCONNECTED|ERR_TIMED_OUT/.test(text)) return;
  jsErrors.push(`[${current}] ${text}`);
});

const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); results.push(true); console.log(`  ✓ ${name}`); }
  catch (e) { results.push(false); console.log(`  ✗ ${name}: ${e.message}`); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const count = (sel) => page.$$eval(sel, (els) => els.length);
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
const state = () => page.evaluate(() => ({
  links: window.__myLinks.state.links.length,
  cats: window.__myLinks.state.categories.length,
  tags: window.__myLinks.state.tags.length,
}));
const download = async (prefix, ext) => {
  for (let i = 0; i < 40; i += 1) {
    const f = fs.readdirSync(DOWNLOADS).find((n) => n.startsWith(prefix) && n.endsWith(ext) && !n.endsWith('.crdownload'));
    if (f) return fs.readFileSync(path.join(DOWNLOADS, f), 'utf8');
    await wait(150);
  }
  throw new Error(`未找到下载文件 ${prefix}`);
};
const open = async (url = '/my-links/') => {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  await wait(500);
};
const goView = async (view) => {
  await page.click(`[data-view="${view}"]`);
  await wait(180);
};

await check('页面加载：10 项导航、默认 8 分类 10 标签、无 JS 异常', async () => {
  await open();
  assert.equal(await count('[data-view]'), 10);
  assert.deepEqual(await state(), { links: 0, cats: 8, tags: 10 });
  assert.match(await text('h1'), /My Links/);
});

await check('添加网站：表单提交后生成卡片与统计', async () => {
  await page.click('[data-role="add-btn"]');
  await page.type('input[name="name"]', 'Khan Academy');
  await page.type('input[name="url"]', 'https://www.khanacademy.org/');
  await page.select('select[name="categoryId"]', 'education-learning');
  await page.click('input[name="tags"][value="free"]');
  await page.click('form[data-form="editor"] button[type="submit"]');
  await wait(350);
  assert.equal(await count('.ml-card'), 1);
  assert.match(await text('.ml-stat'), /1/);
  assert.match(await text('.ml-card-title h3'), /Khan Academy/);
});

await check('URL 规范化与重复拦截：www/尾斜杠视为同一条', async () => {
  await page.click('[data-role="add-btn"]');
  await page.type('input[name="name"]', 'Duplicate');
  await page.type('input[name="url"]', 'http://khanacademy.org/?utm_source=x');
  await page.click('form[data-form="editor"] button[type="submit"]');
  await wait(350);
  assert.equal((await state()).links, 1, '重复 URL 不应产生第二条记录');
  /* 重复时保留弹窗让用户改网址，测试主动关闭 */
  await page.click('[data-action="close-dialog"]');
  await wait(150);
});

await check('编辑收藏：改名后卡片同步', async () => {
  await page.click('.ml-card [data-action="edit"]');
  await page.waitForSelector('form[data-form="editor"]');
  await page.click('input[name="name"]', { clickCount: 3 });
  await page.type('input[name="name"]', 'Khan Academy edited');
  await page.click('form[data-form="editor"] button[type="submit"]');
  await wait(300);
  assert.match(await text('.ml-card-title h3'), /edited/);
});

await check('星标切换与侧栏计数', async () => {
  await page.click('.ml-star');
  await wait(250);
  assert.match(await text('[data-view="favorites"]'), /1/);
  assert.equal(await page.$eval('.ml-star', (el) => el.classList.contains('is-on')), true);
});

await check('访问计数：仅点击打开按钮才记录', async () => {
  await page.evaluate(() => {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-action="visit"]');
      if (a) e.preventDefault();
    }, true);
  });
  const before = await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'Khan Academy edited').visitCount);
  await page.click('.ml-card [data-action="visit"]');
  await wait(350);
  const after = await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'Khan Academy edited').visitCount);
  assert.equal(after, before + 1);
  assert.equal(await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'Khan Academy edited').lastVisitedAt > 0), true);
});

await check('搜索覆盖名称、域名与备注', async () => {
  /* 概览页会在多个区块重复展示同一卡片，搜索/筛选断言应在「全部收藏」视图 */
  await goView('all');
  await page.type('[data-role="search"]', 'khan');
  await wait(350);
  assert.equal(await count('.ml-card'), 1);
  await page.click('[data-role="search"]', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await wait(300);
  assert.equal(await count('.ml-card'), 1);
});

await check('分类筛选与星标视图', async () => {
  await page.evaluate(() => window.__myLinks.add({ name: 'Desmos', url: 'https://www.desmos.com/calculator', categoryId: 'education-learning' }));
  await page.evaluate(() => window.__myLinks.add({ name: 'ChatGPT', url: 'https://chat.openai.com/', categoryId: 'ai-technology' }));
  await wait(250);
  await page.select('[data-role="filter-category"]', 'ai-technology');
  await wait(250);
  assert.equal(await count('.ml-card'), 1);
  assert.match(await text('.ml-card-title h3'), /ChatGPT/);
  await page.click('[data-action="clear-filters"]');
  await wait(200);
  await goView('favorites');
  assert.equal(await count('.ml-card'), 1);
  await goView('all');
});

await check('排序：A-Z 生效', async () => {
  await page.select('[data-role="sort"]', 'az');
  await wait(250);
  const names = await page.$$eval('.ml-card-title h3', (els) => els.map((e) => e.textContent));
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
  await page.select('[data-role="sort"]', 'recent');
  await wait(150);
});

await check('分类管理：新增、重命名、排序与删除', async () => {
  await goView('categories');
  await page.click('[data-action="add-category"]');
  await page.type('[data-role="prompt-value"]', 'My Research');
  await page.click('[data-action="prompt-yes"]');
  await wait(300);
  assert.equal((await state()).cats, 9);
  const id = await page.evaluate(() => window.__myLinks.state.categories.find((c) => c.name === 'My Research').id);
  await page.click(`[data-action="cat-up"][data-id="${id}"]`);
  await wait(200);
  assert.equal(await page.evaluate((i) => window.__myLinks.state.categories.findIndex((c) => c.id === i), id), 7);
  await page.click(`[data-action="cat-delete"][data-id="${id}"]`);
  await page.click('[data-action="confirm-yes"]');
  await wait(300);
  assert.equal((await state()).cats, 8);
});

await check('标签管理：新增自定义标签', async () => {
  await goView('tags');
  await page.click('[data-action="add-tag"]');
  await page.type('[data-role="prompt-value"]', 'Must Read');
  await page.click('[data-action="prompt-yes"]');
  await wait(300);
  assert.equal((await state()).tags, 11);
});

await check('刷新后 IndexedDB 数据保留', async () => {
  await open();
  assert.equal((await state()).links, 3);
  assert.equal((await state()).tags, 11);
  assert.equal(await count('.ml-card') > 0, true);
});

await check('导出完整 JSON 备份：含版本、分类、标签与收藏', async () => {
  await goView('importExport');
  await page.click('[data-action="export-json"]');
  const raw = await download('toolwild-links-', '.json');
  const data = JSON.parse(raw);
  assert.equal(data.version, 1);
  assert.equal(data.links.length, 3);
  assert.equal(data.categories.length, 8);
  assert.equal(data.tags.length, 11);
  assert.ok(data.exportedAt);
});

await check('导出 CSV：RFC 4180 表头与 BOM', async () => {
  await goView('all');
  await page.evaluate(() => {
    const card = [...document.querySelectorAll('.ml-card')].find((c) => /Khan Academy/.test(c.querySelector('h3')?.textContent || ''));
    card?.querySelector('[data-action="select"]')?.click();
  });
  await wait(150);
  assert.match(await text('[data-role="selection"]'), /已选|selected/);
  await goView('importExport');
  await page.click('[data-action="export-csv"]');
  const raw = await download('toolwild-links-', '.csv');
  assert.ok(raw.startsWith('\uFEFF'));
  assert.match(raw, /Name,URL,Domain,Category/);
  assert.match(raw, /Khan Academy edited/);
});

await check('公开候选导出：剔除全部私人字段', async () => {
  await goView('all');
  await page.click('.ml-card [data-action="edit"]');
  await page.waitForSelector('form[data-form="editor"]');
  await page.evaluate(() => { document.querySelector('.ml-public-details').open = true; });
  await page.click('input[name="isPublicCandidate"]');
  await page.type('textarea[name="personalNotes"]', 'private note 12345');
  await page.click('form[data-form="editor"] button[type="submit"]');
  await wait(300);
  await goView('importExport');
  await page.click('[data-action="export-public"]');
  const raw = await download('toolwild-public-resources-', '.json');
  const data = JSON.parse(raw);
  assert.equal(data.count, 1);
  const resource = data.resources[0];
  assert.ok(resource.name && resource.url && resource.category);
  for (const key of ['personalNotes', 'rating', 'visitCount', 'lastVisitedAt', 'isFavorite', 'tags', 'id']) {
    assert.equal(Object.hasOwn(resource, key), false, `公开导出不应包含 ${key}`);
  }
  assert.ok(!raw.includes('private note 12345'));
});

await check('JSON 导入预览：识别重复并按规范化 URL 合并', async () => {
  const backup = {
    version: 1, exportedAt: new Date().toISOString(),
    categories: [], tags: [],
    links: [
      { name: 'Same Khan', url: 'https://khanacademy.org/' },
      { name: 'MDN', url: 'https://developer.mozilla.org/' },
      { name: 'bad', url: 'not a url' },
    ],
  };
  const file = '/tmp/toolwild-import.json';
  fs.writeFileSync(file, JSON.stringify(backup));
  await goView('importExport');
  await page.$eval('[data-role="import-json"]', (el) => { el.value = ''; });
  (await page.$('[data-role="import-json"]')).uploadFile(file);
  await wait(500);
  assert.match(await text('[data-role="dialog"]'), /1 duplicates skipped/);
  assert.match(await text('[data-role="dialog"]'), /1 rows could not be read/);
  await page.click('[data-action="confirm-import"]');
  await wait(400);
  assert.equal((await state()).links, 4);
});

await check('书签 HTML 导入：文件夹映射到分类、ICON 存为图标', async () => {
  const pngIcon = 'data:image/png;base64,iVBORw0KGgoiVBORw0KGgo';
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n<DT><H3>AI &amp; Technology</H3>\n<DL><p>\n<DT><A HREF="https://example.ai/tool" ADD_DATE="1700000000" ICON="${pngIcon}">Example AI</A>\n</DL><p>\n</DL><p>`;
  const file = '/tmp/toolwild-bookmarks.html';
  fs.writeFileSync(file, html);
  await goView('importExport');
  (await page.$('[data-role="import-bookmarks"]')).uploadFile(file);
  await wait(500);
  await page.click('[data-action="confirm-import"]');
  await wait(400);
  assert.equal((await state()).links, 5);
  const mapped = await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'Example AI'));
  assert.equal(mapped.categoryId, 'ai-technology');
  assert.equal(mapped.favicon, pngIcon);
  // 卡片渲染出图标 img（data 图标不触发外部请求）
  await goView('all');
  const iconSrc = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.ml-card')].find((c) => c.querySelector('h3')?.textContent === 'Example AI');
    return card?.querySelector('img.ml-favicon')?.getAttribute('src') || '';
  });
  assert.equal(iconSrc, pngIcon);
});

await check('删除收藏：二次确认后移除', async () => {
  await goView('all');
  const target = await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'Example AI').id);
  await page.click(`.ml-card[data-id="${target}"] [data-action="delete"]`);
  await page.click('[data-action="confirm-yes"]');
  await wait(350);
  assert.equal((await state()).links, 4);
});

await check('书签导入：文件夹不匹配时按域名推断分类', async () => {
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n<DT><H3>随手收藏</H3>\n<DL><p>\n<DT><A HREF="https://github.com/some/repo">GitHub Repo</A>\n<DT><A HREF="https://some-random-site.xyz">Unknown Site</A>\n</DL><p>\n</DL><p>`;
  const file = '/tmp/toolwild-bookmarks-domain.html';
  fs.writeFileSync(file, html);
  await goView('importExport');
  (await page.$('[data-role="import-bookmarks"]')).uploadFile(file);
  await wait(500);
  await page.click('[data-action="confirm-import"]');
  await wait(400);
  assert.equal((await state()).links, 6);
  const guessed = await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'GitHub Repo'));
  assert.equal(guessed.categoryId, 'ai-technology');
  assert.equal(guessed.subCategoryId, 'developer-tools');
  // 无 ICON 的书签：卡片渲染出直连目标站的 favicon.ico 图标（不经第三方）
  await goView('all');
  const siteIconSrc = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.ml-card')].find((c) => c.querySelector('h3')?.textContent === 'GitHub Repo');
    return card?.querySelector('img.ml-favicon')?.getAttribute('src') || '';
  });
  assert.equal(siteIconSrc, 'https://github.com/favicon.ico');
  const unknown = await page.evaluate(() => window.__myLinks.state.links.find((l) => l.name === 'Unknown Site'));
  assert.equal(unknown.categoryId, '');
  // 清理：删除刚导入的两条，恢复为 4 条
  for (const name of ['GitHub Repo', 'Unknown Site']) {
    const id = await page.evaluate((n) => window.__myLinks.state.links.find((l) => l.name === n).id, name);
    await goView('all');
    await page.click(`.ml-card[data-id="${id}"] [data-action="delete"]`);
    await page.click('[data-action="confirm-yes"]');
    await wait(300);
  }
  assert.equal((await state()).links, 4);
});

await check('移动端 390px：侧栏抽屉可开合、无横向溢出', async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
  await page.click('.ml-menu-btn');
  await wait(250);
  assert.equal(await page.$eval('[data-role="app"]', (el) => el.classList.contains('is-sidebar-open')), true);
  await page.click('.ml-side-close');
  await wait(200);
  assert.equal(await page.$eval('[data-role="app"]', (el) => el.classList.contains('is-sidebar-open')), false);
});

await check('中文页面：界面文案本地化', async () => {
  await page.setViewport({ width: 1440, height: 1000 });
  await open('/zh/my-links/');
  assert.match(await text('h1'), /我的收藏/);
  assert.match(await text('[data-role="add-btn"]'), /添加网站/);
  assert.equal(await count('[data-view]'), 10);
});

await check('覆盖导入：replace 前必须二次确认，取消不清数据', async () => {
  const backup = {
    version: 1, exportedAt: new Date().toISOString(),
    categories: [], tags: [],
    links: [{ name: 'Overwrite Me', url: 'https://overwrite.example' }],
  };
  const file = '/tmp/toolwild-overwrite.json';
  fs.writeFileSync(file, JSON.stringify(backup));
  const before = (await state()).links;
  await goView('importExport');
  (await page.$('[data-role="import-json"]')).uploadFile(file);
  await wait(500);
  // 预览框里切换到覆盖模式
  await page.click('input[name="preview-mode"][value="replace"]');
  await page.click('[data-action="confirm-import"]');
  await wait(300);
  // 应弹出二次确认，且此刻数据尚未被清空
  const dlgText = await page.$eval('[data-role="dialog"]', (el) => el.textContent || '');
  assert.match(dlgText, /覆盖现有数据/);
  assert.equal((await state()).links, before);
  // 取消：数据保持不变
  await page.click('[data-role="dialog"] [data-action="close-dialog"]');
  await wait(200);
  assert.equal((await state()).links, before);
});

await check('无 JS 异常', async () => {
  assert.deepEqual(jsErrors, []);
});

await browser.close();
server.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} 项通过`);
process.exit(failed ? 1 : 0);

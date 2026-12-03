/**
 * 五子棋浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 * 覆盖：棋盘渲染、人机应手、思考态、悔棋、双人连五、重新开始、交换先手、
 *       音效开关持久化、复制棋谱、全屏、移动端触控、双语文案、SEO。
 * 用法：node scripts/gomoku-smoke.mjs
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 4326;
const DIST = path.resolve('dist');
const BASE = `http://127.0.0.1:${PORT}`;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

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
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 960 });
const ctx = await browser.defaultBrowserContext();
await ctx.overridePermissions(BASE, ['clipboard-read', 'clipboard-write']);

const jsErrors = [];
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') jsErrors.push(`[console ${current}] ${m.text()}`); });

const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}: ${e.message}`); }
}

const go = async (url) => {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  await new Promise((r) => setTimeout(r, 250));
};

/** 按棋盘交点点击：坐标与 gomoku.astro 的 PAD=32 / GAP=38 对齐 */
const clickAt = async (x, y) => {
  await page.$eval('[data-role="board"]', (el) => el.scrollIntoView({ block: 'center' }));
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width };
  });
  const s = box.width / 596;
  await page.mouse.click(box.left + (32 + x * 38) * s, box.top + (32 + y * 38) * s);
};

const stones = () => page.$$eval('.gm-stone', (els) => els.length);
const turnText = () => page.$eval('[data-role="turn-text"]', (el) => el.textContent.trim());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- 页面与 SEO ---------------- */

await check('英文页 SEO 标题与描述精确匹配', async () => {
  await go('/games/gomoku/');
  const meta = await page.evaluate(() => ({
    title: document.title,
    desc: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    h1: document.querySelector('h1')?.textContent.trim(),
  }));
  assert.equal(meta.title, 'Free Online Gomoku - Play Five in a Row | ToolWild');
  assert.equal(meta.desc, 'Play Gomoku online for free. Challenge a friend or play against AI with three difficulty levels. No registration required.');
  assert.ok(meta.canonical.endsWith('/games/gomoku/'), `canonical 异常: ${meta.canonical}`);
  assert.ok(meta.h1.includes('Gomoku'));
});

await check('棋盘渲染 15×15 网格与 5 个星位', async () => {
  const info = await page.evaluate(() => ({
    lines: document.querySelectorAll('.gm-line').length,
    stars: document.querySelectorAll('.gm-star').length,
    stones: document.querySelectorAll('.gm-stone').length,
    linesH: [...document.querySelectorAll('.gm-line')].filter((l) => l.getAttribute('y1') === l.getAttribute('y2')).length,
    linesV: [...document.querySelectorAll('.gm-line')].filter((l) => l.getAttribute('x1') === l.getAttribute('x2')).length,
  }));
  assert.equal(info.lines, 30, '应有 15 横 + 15 竖');
  assert.equal(info.linesH, 15);
  assert.equal(info.linesV, 15);
  assert.equal(info.stars, 5, '15 路棋盘应有 5 个星位');
  assert.equal(info.stones, 0, '初始应无棋子');
});

await check('首屏完整显示棋盘与工具栏', async () => {
  const layout = await page.evaluate(() => {
    const b = document.querySelector('[data-role="board"]').getBoundingClientRect();
    return { bottom: b.bottom, vh: window.innerHeight, width: b.width, height: b.height };
  });
  assert.ok(layout.bottom <= layout.vh, `棋盘超出首屏: ${layout.bottom} > ${layout.vh}`);
  assert.ok(Math.abs(layout.width - layout.height) < 2, '棋盘应保持正方形');
  assert.ok(layout.width >= 520, `桌面棋盘偏小: ${layout.width}`);
});

/* ---------------- 人机对弈 ---------------- */

await check('人机模式：落子后电脑在后台应手', async () => {
  assert.equal(await stones(), 0);
  await clickAt(7, 7);
  await wait(80);
  assert.ok(await stones() >= 1, '人类落子应立即出现');

  for (let i = 0; i < 40 && (await stones()) < 2; i += 1) await wait(100);
  assert.equal(await stones(), 2, '电脑应落一子');

  // 应手必须落在已有棋子附近（候选点只在两格内），不能是随机远处
  const dist = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.gm-stone-face')].map((e) => ({
      x: Math.round((+e.getAttribute('cx') - 32) / 38),
      y: Math.round((+e.getAttribute('cy') - 32) / 38),
    }));
    const [a, b] = c;
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  });
  assert.ok(dist <= 2, `AI 应手距离过远: ${dist}`);
  assert.ok((await turnText()).includes('Your move'), `应回到你的回合，实际: ${await turnText()}`);
  const moves = await page.$$eval('.gm-move-row', (els) => els.length);
  assert.equal(moves, 1, '棋谱应记录一行（两手）');
});

await check('悔棋一次撤回「自己 + 电脑」两手', async () => {
  await page.click('[data-action="undo"]');
  await wait(250);
  assert.equal(await stones(), 0, '悔棋后应回到空盘');
  const empty = await page.$('.gm-movelist .gm-empty');
  assert.ok(empty, '棋谱应显示空状态');
});

await check('切换难度后 AI 仍然应手', async () => {
  await page.select('[data-role="level"]', 'hard');
  await clickAt(7, 7);
  for (let i = 0; i < 60 && (await stones()) < 2; i += 1) await wait(100);
  assert.equal(await stones(), 2, 'Hard 难度应落子');
});

await check('交换先手后电脑执黑先行', async () => {
  await page.click('[data-action="swap"]');
  for (let i = 0; i < 40 && (await stones()) < 1; i += 1) await wait(100);
  assert.equal(await stones(), 1, 'AI 执黑应自动先落一子');
  const names = await page.$$eval('.gm-player-name', (els) => els.map((e) => e.textContent.trim()));
  assert.deepEqual(names, ['Computer', 'You'], `上为电脑执黑、下为你执白，实际 ${names}`);
  await page.click('[data-action="swap"]');
  await wait(300);
});

/* ---------------- 双人对弈 ---------------- */

await check('双人模式：垂直五连触发胜利', async () => {
  await page.click('[data-mode="pvp"]');
  await wait(250);
  assert.equal(await stones(), 0, '切换模式应重开');

  // 黑：(0,0)→(0,4)；白：(5,5)→(5,8)
  const seq = [[0, 0], [5, 5], [0, 1], [5, 6], [0, 2], [5, 7], [0, 3], [5, 8], [0, 4]];
  for (const [x, y] of seq) { await clickAt(x, y); await wait(60); }

  assert.equal(await stones(), 9);
  const result = await page.evaluate(() => ({
    visible: !document.querySelector('[data-role="result"]').hidden,
    title: document.querySelector('[data-role="result-title"]').textContent.trim(),
    rings: document.querySelectorAll('.gm-win-ring').length,
    line: Boolean(document.querySelector('.gm-win-line')),
    turn: document.querySelector('[data-role="turn-text"]').textContent.trim(),
  }));
  assert.equal(result.visible, true, '应弹出结果');
  assert.equal(result.title, 'Black wins');
  assert.equal(result.rings, 5, '应高亮五枚获胜棋子');
  assert.equal(result.line, true, '应画出胜利连线');
  assert.equal(result.turn, 'Black wins');
});

await check('结果浮层「New game」可重开', async () => {
  await page.click('.gm-result [data-action="restart"]');
  await wait(250);
  assert.equal(await stones(), 0);
  const hidden = await page.$eval('[data-role="result"]', (el) => el.hidden);
  assert.equal(hidden, true);
});

await check('双人模式交换先手改为白方先行', async () => {
  await page.click('[data-action="swap"]');
  await wait(200);
  assert.ok((await turnText()).includes('White'), `应轮到白方，实际: ${await turnText()}`);
  await page.click('[data-action="swap"]');
  await wait(150);
});

/* ---------------- 交互细节 ---------------- */

await check('音效开关可关闭并在刷新后保持', async () => {
  const before = await page.$eval('[data-role="sound-btn"]', (el) => el.getAttribute('aria-pressed'));
  assert.equal(before, 'true');
  await page.click('[data-role="sound-btn"]');
  await wait(120);
  const after = await page.$eval('[data-role="sound-btn"]', (el) => el.getAttribute('aria-pressed'));
  assert.equal(after, 'false');

  await page.reload({ waitUntil: 'networkidle2' });
  await wait(250);
  const persisted = await page.$eval('[data-role="sound-btn"]', (el) => el.getAttribute('aria-pressed'));
  assert.equal(persisted, 'false', '音效偏好应写入 localStorage');
  await page.click('[data-role="sound-btn"]');
  await wait(100);
});

await check('复制棋谱写入剪贴板', async () => {
  await page.click('[data-mode="pvp"]');
  await wait(200);
  await clickAt(7, 7);
  await clickAt(8, 8);
  await wait(200);
  await page.click('[data-action="copy"]');
  await wait(250);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(clip.includes('H8') && clip.includes('I7'), `剪贴板内容异常: ${clip}`);
});

await check('全屏可进入并退出', async () => {
  await page.click('[data-action="fullscreen"]');
  await wait(500);
  const on = await page.evaluate(() => Boolean(document.fullscreenElement) || document.querySelector('.gm').classList.contains('is-immersive'));
  assert.equal(on, true, '应进入全屏或沉浸层');
  await page.keyboard.press('Escape');
  await wait(400);
  const off = await page.evaluate(() => Boolean(document.fullscreenElement) || document.querySelector('.gm').classList.contains('is-immersive'));
  if (off) {
    await page.click('[data-action="fullscreen"]');
    await wait(400);
  }
  const now = await page.evaluate(() => Boolean(document.fullscreenElement) || document.querySelector('.gm').classList.contains('is-immersive'));
  assert.equal(now, false, '应能退出全屏');
});

await check('AI 不在主线程同步阻塞（Worker 已加载）', async () => {
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource')
    .some((e) => /worker-.*\.js/.test(e.name)));
  assert.equal(loaded, true, '应加载 Worker 脚本');
});

/* ---------------- 移动端 ---------------- */

await check('手机端无横向溢出且可触控落子', async () => {
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  await go('/games/gomoku/');
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    board: document.querySelector('[data-role="board"]').getBoundingClientRect().width,
    vw: window.innerWidth,
  }));
  assert.ok(layout.overflow <= 2, `横向溢出 ${layout.overflow}px`);
  assert.ok(layout.board > layout.vw * 0.8, `棋盘应接近满宽，实际 ${layout.board}/${layout.vw}`);

  await clickAt(7, 7);
  await wait(80);
  assert.ok(await stones() >= 1, '触控应能落子');
  for (let i = 0; i < 40 && (await stones()) < 2; i += 1) await wait(100);
  assert.equal(await stones(), 2, '手机端 AI 也应应手');
});

await check('平板宽度（820px）布局正常', async () => {
  await page.setViewport({ width: 820, height: 1180, hasTouch: true });
  await go('/games/gomoku/');
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    board: document.querySelector('[data-role="board"]').getBoundingClientRect().width,
  }));
  assert.ok(layout.overflow <= 2, `横向溢出 ${layout.overflow}px`);
  assert.ok(layout.board > 500, `平板棋盘偏小: ${layout.board}`);
  await page.setViewport({ width: 1440, height: 960 });
});

/* ---------------- 中文页 ---------------- */

await check('中文页文案与 SEO 本地化', async () => {
  await go('/zh/games/gomoku/');
  const info = await page.evaluate(() => ({
    lang: document.documentElement.getAttribute('lang'),
    title: document.title,
    h1: document.querySelector('h1')?.textContent.trim(),
    turn: document.querySelector('[data-role="turn-text"]').textContent.trim(),
    howto: document.querySelectorAll('.game-step').length,
    faqs: document.querySelectorAll('.game-faq details').length,
    terms: document.querySelectorAll('.game-term').length,
  }));
  assert.equal(info.lang, 'zh-CN');
  assert.ok(info.title.includes('五子棋'), `标题: ${info.title}`);
  assert.ok(info.h1.includes('五子棋'));
  assert.equal(info.turn, '轮到你了');
  assert.ok(info.howto >= 4, '应有玩法步骤');
  assert.ok(info.faqs >= 5, '应有 FAQ');
  assert.ok(info.terms >= 4, '应有战术说明');
});

await check('五子棋已进入棋类列表与 sitemap', async () => {
  await go('/games/');
  const cards = await page.$$eval('.game-card h3', (els) => els.map((e) => e.textContent.trim()));
  assert.ok(cards.some((c) => c.includes('Gomoku')), `列表缺少 Gomoku: ${cards.join(', ')}`);

  const sitemap = await page.evaluate(async () => {
    const res = await fetch('/sitemap.xml');
    return res.text();
  });
  assert.ok(sitemap.includes('/games/gomoku/'), 'sitemap 应包含五子棋');
  assert.ok(sitemap.includes('/zh/games/gomoku/'), 'sitemap 应包含中文五子棋');
});

await browser.close();
server.close();

console.log(`\n通过 ${results.filter((r) => r.ok).length}/${results.length} 项`);
if (jsErrors.length) {
  console.log('\n页面 JavaScript 错误:');
  [...new Set(jsErrors)].forEach((e) => console.log('  - ' + e));
}
const failed = results.filter((r) => !r.ok);
if (failed.length || jsErrors.length) {
  failed.forEach((r) => console.log(`失败: ${r.name} -> ${r.error}`));
  process.exitCode = 1;
} else {
  console.log('✓ 全部五子棋冒烟测试通过，无 JS 运行时错误');
}

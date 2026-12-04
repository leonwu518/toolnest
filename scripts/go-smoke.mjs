/**
 * 围棋浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 *
 * 覆盖：19/9 路渲染、落子与坐标、提子、禁自杀、劫争、停一手、
 *       终局确认双方确认、悔棋、两种规则切换、手数、SGF 复制、
 *       移动端触控与横向溢出、双语文案、SEO。
 *
 * 用法：npm run smoke:go
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 4327;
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
await page.setViewport({ width: 1440, height: 1000 });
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
  await new Promise((r) => setTimeout(r, 260));
};

/** 按交叉点点击；每次重新取矩形，兼容滚动与棋盘尺寸切换 */
async function clickPoint(x, y, size) {
  await page.$eval('[data-role="board-wrap"]', (el) => el.scrollIntoView({ block: 'center' }));
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width };
  });
  const gap = (1000 - 108) / (size - 1);
  await page.mouse.click(
    box.left + ((54 + x * gap) / 1000) * box.width,
    box.top + ((54 + y * gap) / 1000) * box.width,
  );
  await new Promise((r) => setTimeout(r, 45));
}

const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
const count = (sel) => page.$$eval(sel, (els) => els.length);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- 页面与 SEO ---------------- */

await check('英文页 SEO 标题与描述精确匹配', async () => {
  await go('/games/go/');
  assert.equal(await page.title(), 'Play Go Online Free - Baduk Board Game | ToolWild');
  const desc = await page.$eval('meta[name="description"]', (el) => el.content);
  assert.equal(desc, 'Play Go online for free on 9x9, 13x13 and 19x19 boards. Learn Go rules, practice strategies and challenge a friend.');
});

await check('中文页标题与 H1 正确', async () => {
  await go('/zh/games/go/');
  assert.equal(await page.title(), '免费在线围棋 - 9路/13路/19路棋盘 | ToolWild');
  assert.match(await text('h1'), /围棋/);
});

await check('结构化数据含 GameApplication / HowTo / FAQ', async () => {
  const ld = await page.$$eval('script[type="application/ld+json"]', (els) => els.map((el) => el.textContent).join('\n'));
  assert.ok(ld.includes('GameApplication'));
  assert.ok(ld.includes('HowTo'));
  assert.ok(ld.includes('FAQPage'));
});

/* ---------------- 棋盘渲染 ---------------- */

await check('19 路棋盘：19 横 19 竖、9 个星位、四边坐标', async () => {
  await go('/games/go/');
  assert.equal(await count('.go-line'), 38);
  assert.equal(await count('.go-star'), 9);
  assert.equal(await count('.go-coord'), 76); // 上下各 19 列标 + 左右各 19 行号
  assert.equal(await count('.go-stone'), 0);
  assert.match(await text('[data-role="turn-text"]'), /Black/);
});

await check('9 路与 13 路切换后网格与星位正确', async () => {
  await page.click('[data-size="9"]');
  await wait(180);
  assert.equal(await count('.go-line'), 18);
  assert.equal(await count('.go-star'), 5);

  await page.click('[data-size="13"]');
  await wait(180);
  assert.equal(await count('.go-line'), 26);
  assert.equal(await count('.go-star'), 5);
});

/* ---------------- 落子与提子 ---------------- */

await check('19 路落子：棋子、轮次与棋谱坐标同步', async () => {
  await page.click('[data-size="19"]');
  await wait(180);
  await clickPoint(3, 3, 19);
  await clickPoint(15, 15, 19);
  await clickPoint(9, 9, 19);

  assert.equal(await count('.go-stone'), 3);
  assert.match(await text('[data-role="turn-text"]'), /White/);
  const moves = await text('[data-role="move-list"]');
  assert.match(moves, /D16/);
  assert.match(moves, /Q4/);
  assert.match(moves, /K10/);
  assert.equal(await count('.go-last'), 1, '最后一手标记');
});

await check('对局中换棋盘需要二次确认，避免误触丢棋', async () => {
  await page.click('[data-size="9"]');
  await wait(120);
  assert.equal(await count('.go-line'), 38, '第一次点击只提示，不换棋盘');
  assert.match(await page.$eval('[data-role="toast"]', (el) => el.textContent), /new game/i);
  await page.click('[data-size="9"]');
  await wait(180);
  assert.equal(await count('.go-line'), 18, '再次点击才真正换棋盘');
});

await check('9 路提子：白子被提走并计入黑方提子数', async () => {
  await clickPoint(3, 4, 9); // 黑
  await clickPoint(4, 4, 9); // 白（被围）
  await clickPoint(4, 3, 9); // 黑
  await clickPoint(8, 8, 9); // 白
  await clickPoint(4, 5, 9); // 黑
  await clickPoint(8, 7, 9); // 白
  await clickPoint(5, 4, 9); // 黑提子

  assert.equal(await count('.go-stone'), 6, '7 手落子，提掉 1 子');
  assert.equal(await text('[data-role="cap-black"]'), '1');
  assert.match(await text('[data-role="move-list"]'), /F5/);
});

await check('禁止自杀：提示原因且棋盘不变', async () => {
  await page.click('[data-action="restart"]');
  await wait(180);
  await clickPoint(0, 1, 9); // 黑
  await clickPoint(8, 8, 9); // 白
  await clickPoint(1, 0, 9); // 黑
  const before = await count('.go-stone');
  await clickPoint(0, 0, 9); // 白自杀
  await wait(120);
  const toast = await page.$eval('[data-role="toast"]', (el) => el.textContent.trim());
  assert.match(toast, /Suicide/i);
  assert.equal(await count('.go-stone'), before);
});

/* ---------------- 劫 ---------------- */

await check('劫：提劫后立即回提被拒绝，并显示劫标记', async () => {
  await page.click('[data-action="restart"]');
  await wait(180);
  await clickPoint(3, 4, 9); // B
  await clickPoint(4, 4, 9); // W
  await clickPoint(4, 3, 9); // B
  await clickPoint(5, 3, 9); // W
  await clickPoint(4, 5, 9); // B
  await clickPoint(5, 5, 9); // W
  await clickPoint(0, 0, 9); // B 别处
  await clickPoint(6, 4, 9); // W
  await clickPoint(5, 4, 9); // B 提劫
  await wait(120);

  assert.equal(await count('.go-ko'), 1, '禁着点应有方框标记');
  const before = await count('.go-stone');
  await clickPoint(4, 4, 9); // W 立即回提
  await wait(120);
  const toast = await page.$eval('[data-role="toast"]', (el) => el.textContent.trim());
  assert.match(toast, /Ko:/);
  assert.equal(await count('.go-stone'), before, '回提被拒绝，棋子数不变');
});

/* ---------------- 停一手 / 终局确认 ---------------- */

await check('双方停一手进入终局确认，显示数目与规则', async () => {
  await page.click('[data-action="pass"]');
  await wait(120);
  assert.equal(await page.$eval('[data-role="score-card"]', (el) => el.hidden), true, '单次停手不进入数目');

  await page.click('[data-action="pass"]');
  await wait(180);
  assert.equal(await page.$eval('[data-role="score-card"]', (el) => el.hidden), false);
  assert.match(await text('[data-role="score-rules"]'), /Chinese rules/);
  const body = await text('[data-role="score-body"]');
  assert.match(body, /Stones/);
  assert.match(body, /Territory/);
  assert.match(body, /Komi/);
  assert.match(body, /Total/);
});

await check('终局确认：标记死子改变数目、重置确认，并可继续对弈', async () => {
  await page.click('[data-confirm="1"]');
  await wait(100);
  assert.equal(await page.$eval('[data-confirm="1"]', (el) => el.disabled), true);

  const before = await text('[data-role="score-body"]');
  await clickPoint(5, 3, 9); // 点一颗白子，整块标死
  await wait(150);
  assert.equal(await count('.go-stone.is-dead'), 1);
  assert.notEqual(await text('[data-role="score-body"]'), before, '数目表应随死子变化');
  assert.equal(await page.$eval('[data-confirm="1"]', (el) => el.disabled), false, '改死子后确认作废');

  await page.click('[data-action="resume"]');
  await wait(150);
  assert.equal(await page.$eval('[data-role="score-card"]', (el) => el.hidden), true);
  assert.match(await text('[data-role="turn-text"]'), /to play/);

  await page.click('[data-action="pass"]');
  await page.click('[data-action="pass"]');
  await wait(180);
  assert.equal(await page.$eval('[data-role="score-card"]', (el) => el.hidden), false);
});

await check('单方确认不结束，双方确认后出结果', async () => {
  await page.click('[data-confirm="1"]');
  await wait(120);
  assert.equal(await page.$eval('[data-confirm="1"]', (el) => el.disabled), true);
  assert.equal(await page.$eval('[data-role="score-result"]', (el) => el.hidden), true);

  await page.click('[data-confirm="2"]');
  await wait(150);
  const result = await text('[data-role="score-result"]');
  assert.match(result, /(Black|White) wins|Draw/);
  assert.match(await text('[data-role="turn-text"]'), /(Black|White) wins|Draw/);
});

await check('悔棋从终局回到对局，并撤回停手', async () => {
  await page.click('[data-action="undo"]');
  await wait(150);
  assert.equal(await page.$eval('[data-role="score-card"]', (el) => el.hidden), true);
  assert.match(await text('[data-role="turn-text"]'), /(Black|White) to play/);
});

/* ---------------- 规则切换与棋谱 ---------------- */

await check('切换日本规则：贴目 6.5、数目法文案与确认流程', async () => {
  await page.click('[data-ruleset="japanese"]');
  await wait(120);
  await page.click('[data-ruleset="japanese"]');
  await wait(180);
  assert.match(await text('[data-role="rules-hint"]'), /Territory scoring/);
  assert.equal(await text('[data-role="komi"]'), 'Komi 6.5');

  await page.click('[data-action="pass"]');
  await page.click('[data-action="pass"]');
  await wait(180);
  assert.match(await text('[data-role="score-rules"]'), /Japanese rules/);
  assert.match(await text('[data-role="score-body"]'), /Prisoners/);
});

await check('显示手数：棋子内出现手数', async () => {
  await page.click('[data-action="undo"]');
  await wait(150);
  await page.click('[data-role="numbers"]');
  await wait(150);
  assert.equal(await count('.go-stone-num'), await count('.go-stone'));
  await page.click('[data-role="numbers"]');
});

await check('复制 SGF 含棋盘、规则与贴目', async () => {
  await page.click('[data-action="copy-sgf"]');
  await wait(220);
  const sgf = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(sgf, /^\(;GM\[1\]FF\[4\]/);
  assert.match(sgf, /SZ\[9\]/);
  assert.match(sgf, /RU\[Japanese\]/);
  assert.match(sgf, /KM\[6\.5\]/);
  assert.match(await page.$eval('[data-role="toast"]', (el) => el.textContent), /Copied/);
});

/* ---------------- 移动端 ---------------- */

await check('390px 无横向溢出，触控可落子', async () => {
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await go('/zh/games/go/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.equal(overflow, 0);

  await page.tap('[data-size="9"]');
  await wait(180);
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width };
  });
  const gap = (1000 - 108) / 8;
  await page.touchscreen.tap(
    box.left + ((54 + 4 * gap) / 1000) * box.width,
    box.top + ((54 + 4 * gap) / 1000) * box.width,
  );
  await wait(200);
  assert.equal(await count('.go-stone'), 1);
  assert.match(await text('[data-role="turn-text"]'), /白方/);
});

await check('全程无 JS 异常', async () => {
  assert.deepEqual(jsErrors, []);
});

await browser.close();
server.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n围棋冒烟 ${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  for (const f of failed) console.log(`  - ${f.name}: ${f.error}`);
  process.exit(1);
}

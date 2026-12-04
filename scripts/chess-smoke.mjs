/**
 * 国际象棋浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 *
 * 覆盖：8×8 与 32 子渲染、选中与合法落点、落子记谱、王车易位、
 *       吃过路兵、将死判定、悔棋、认输、PGN 剪贴板、棋盘翻转、
 *       移动端触控与横向溢出、音效开关与发声、双语文案与 SEO。
 *
 * 用法：npm run smoke:chess
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 4328;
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
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
const ctx = await browser.defaultBrowserContext();
await ctx.overridePermissions(BASE, ['clipboard-read', 'clipboard-write']);

/* 统计真实 Web Audio 调用，用来证明音效不是只改了按钮样式 */
await page.evaluateOnNewDocument(() => {
  window.__audio = { ctx: 0, osc: 0, buf: 0 };
  const Real = window.AudioContext;
  if (!Real) return;
  window.AudioContext = class extends Real {
    constructor(...args) { super(...args); window.__audio.ctx += 1; }
    createOscillator() { window.__audio.osc += 1; return super.createOscillator(); }
    createBufferSource() { window.__audio.buf += 1; return super.createBufferSource(); }
  };
});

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

const FILES = 'abcdefgh';
const toIndex = (name) => (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]);

async function open(url) {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  await wait(260);
}

/** 按格子点击；每次重取矩形，兼容滚动与棋盘翻转 */
async function clickSquare(name, { flip = false } = {}) {
  await page.$eval('[data-role="board-wrap"]', (el) => el.scrollIntoView({ block: 'center' }));
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width };
  });
  const i = toIndex(name);
  let row = i >> 3;
  let col = i & 7;
  if (flip) { row = 7 - row; col = 7 - col; }
  const unit = box.width / 880; // 视图 880，棋盘 800，四周各 40 边距
  await page.mouse.click(
    box.left + (40 + (col + 0.5) * 100) * unit,
    box.top + (40 + (row + 0.5) * 100) * unit,
  );
  await wait(45);
}

async function tapSquare(name) {
  await page.$eval('[data-role="board-wrap"]', (el) => el.scrollIntoView({ block: 'center' }));
  await wait(80);
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width };
  });
  const i = toIndex(name);
  const unit = box.width / 880;
  await page.touchscreen.tap(
    box.left + (40 + ((i & 7) + 0.5) * 100) * unit,
    box.top + (40 + ((i >> 3) + 0.5) * 100) * unit,
  );
  await wait(90);
}

const play = async (from, to, opts) => { await clickSquare(from, opts); await clickSquare(to, opts); };
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
/** 棋谱最后一条记谱（一格里可能只有白方，也可能黑白都有） */
const lastSan = () => page.$$eval('.ch-move-row .mv', (els) => els.map((el) => el.textContent.trim()).filter(Boolean).pop() || '');
const count = (sel) => page.$$eval(sel, (els) => els.length);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const audioCount = () => page.evaluate(() => ({ ...window.__audio }));

/* ---------------- 页面与 SEO ---------------- */

await check('英文页 SEO 标题与描述精确匹配', async () => {
  await open('/games/chess/');
  assert.equal(await page.title(), 'Play Chess Online Free - Classic Chess Game | ToolWild');
  const desc = await page.$eval('meta[name="description"]', (el) => el.content);
  assert.equal(desc, 'Play chess online for free. Challenge a friend or practice against computer AI. Learn chess rules and improve your skills.');
});

await check('中文页标题与 H1 正确', async () => {
  await open('/zh/games/chess/');
  assert.equal(await page.title(), '免费在线国际象棋 - 经典棋类对弈 | ToolWild');
  assert.match(await text('h1'), /国际象棋/);
});

await check('结构化数据含 GameApplication / HowTo / FAQ', async () => {
  const ld = await page.$$eval('script[type="application/ld+json"]', (els) => els.map((el) => el.textContent).join('\n'));
  assert.ok(ld.includes('GameApplication'));
  assert.ok(ld.includes('HowTo'));
  assert.ok(ld.includes('FAQPage'));
});

/* ---------------- 棋盘渲染 ---------------- */

await check('8×8 棋盘：64 格、32 子、16 个坐标', async () => {
  await open('/games/chess/');
  assert.equal(await count('.ch-sq'), 64);
  assert.equal(await count('.ch-piece'), 32);
  assert.equal(await count('.ch-coord'), 16);
  assert.equal(await count('[data-sq="e1"][data-piece="K"]'), 1);
  assert.equal(await count('[data-sq="d8"][data-piece="q"]'), 1);
  assert.match(await text('[data-role="turn-text"]'), /White to move/);
  assert.equal(await count('.ch-move-row'), 0);
});

await check('选中兵只显示两个落点，且不显示吃子圈', async () => {
  await clickSquare('e2');
  assert.equal(await count('.ch-sq.is-selected'), 1);
  assert.equal(await count('.ch-hint-dot'), 2);
  assert.equal(await count('.ch-hint-capture'), 0);
});

await check('落子：棋子移动、棋谱记 e4、轮次交给黑方', async () => {
  await clickSquare('e4');
  assert.equal(await count('[data-sq="e4"][data-piece="P"]'), 1);
  assert.equal(await count('[data-sq="e2"]'), 1, 'e2 只剩空格');
  assert.equal(await count('[data-sq="e2"][data-piece]'), 0);
  assert.equal(await text('.ch-move-row .mv'), 'e4');
  assert.match(await text('[data-role="turn-text"]'), /Black to move/);
  assert.equal(await count('.ch-sq.is-last'), 2, '起点与终点都高亮');
});

await check('轮到黑方时点白子会提示，不会误走', async () => {
  await clickSquare('d2');
  await wait(120);
  assert.match(await text('[data-role="toast"]'), /not your piece/i);
  assert.equal(await count('.ch-sq.is-selected'), 0);
});

await check('非法落点被静默忽略，棋盘不变', async () => {
  const before = await count('.ch-piece');
  await clickSquare('d2');
  await clickSquare('d5');
  assert.equal(await count('.ch-piece'), before);
  assert.equal(await count('.ch-move-row'), 1, '仍然只有 e4 这一手');
});

/* ---------------- 王车易位 ---------------- */

await check('王车易位：短易位后王在 g1、车在 f1，记谱 O-O', async () => {
  await page.click('[data-action="restart"]');
  await wait(120);
  await page.click('[data-action="restart"]');
  await wait(180);
  await play('e2', 'e4');
  await play('e7', 'e5');
  await play('g1', 'f3');
  await play('b8', 'c6');
  await play('f1', 'c4');
  await play('f8', 'c5');

  await clickSquare('e1');
  assert.equal(await count('.ch-hint-dot'), 3, '王有三个落点（含易位）');
  await clickSquare('g1');

  assert.equal(await count('[data-sq="g1"][data-piece="K"]'), 1);
  assert.equal(await count('[data-sq="f1"][data-piece="R"]'), 1);
  assert.equal(await count('[data-sq="h1"][data-piece="R"]'), 0, 'h1 上的车已经移走');
  assert.equal(await lastSan(), 'O-O');
});

await check('悔棋把易位整手退回，王回到 e1', async () => {
  await page.click('[data-action="undo"]');
  await wait(150);
  assert.equal(await count('[data-sq="e1"][data-piece="K"]'), 1);
  assert.equal(await count('[data-sq="h1"][data-piece="R"]'), 1);
  assert.equal(await count('.ch-move-row'), 3, '棋谱回到 6 手（3 行）');
});

/* ---------------- 吃过路兵 ---------------- */

await check('吃过路兵：白兵落在 d6，黑兵从 d5 被拿走', async () => {
  await page.click('[data-action="restart"]');
  await wait(120);
  await page.click('[data-action="restart"]');
  await wait(180);
  await play('e2', 'e4');
  await play('a7', 'a6');
  await play('e4', 'e5');
  await play('d7', 'd5');
  await play('e5', 'd6');

  assert.equal(await count('[data-sq="d6"][data-piece="P"]'), 1);
  assert.equal(await count('[data-sq="d5"][data-piece="p"]'), 0, '被吃的黑兵已移除');
  assert.equal(await lastSan(), 'exd6');
});

/* ---------------- 将死 ---------------- */

await check('学者将死：判定白胜、棋盘锁定、记谱带 #', async () => {
  await page.click('[data-action="restart"]');
  await wait(120);
  await page.click('[data-action="restart"]');
  await wait(180);
  await play('e2', 'e4');
  await play('e7', 'e5');
  await play('f1', 'c4');
  await play('b8', 'c6');
  await play('d1', 'h5');
  await play('g8', 'f6');
  await play('h5', 'f7');

  assert.match(await text('[data-role="turn-text"]'), /Checkmate — White wins/);
  assert.equal(await count('.ch-sq.is-check'), 1, '被将死的王标红');
  assert.equal(await lastSan(), 'Qxf7#');
  assert.equal(await page.$eval('[data-role="board"]', (el) => el.classList.contains('is-locked')), true);

  const before = await count('.ch-piece');
  await clickSquare('e4');
  assert.equal(await count('.ch-piece'), before, '终局后不能再动子');
});

await check('终局后可以悔棋继续下', async () => {
  await page.click('[data-action="undo"]');
  await wait(150);
  assert.match(await text('[data-role="turn-text"]'), /White to move/, '退回白方走棋');
  assert.equal(await count('.ch-sq.is-check'), 0, '将死那一手已撤回，黑王不再被将');
  assert.equal(await lastSan(), 'Nf6');
});

/* ---------------- 认输与 PGN ---------------- */

await check('认输需要二次确认，白方认输则黑方胜', async () => {
  await page.click('[data-action="resign"]');
  await wait(120);
  assert.match(await text('[data-role="toast"]'), /again to confirm/i);
  assert.match(await text('[data-role="turn-text"]'), /White to move/, '第一次点击只是确认提示');
  await page.click('[data-action="resign"]');
  await wait(150);
  assert.match(await text('[data-role="turn-text"]'), /Black wins/);
});

await check('PGN 复制到剪贴板：头信息、记谱与结果齐全', async () => {
  await page.click('[data-action="copy-pgn"]');
  await wait(250);
  const pgn = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(pgn, /\[Event "Casual Game"\]/);
  assert.match(pgn, /\[Result "0-1"\]/);
  assert.match(pgn, /1\. e4 e5 2\. Bc4 Nc6 3\. Qh5 Nf6 0-1/);
});

/* ---------------- 翻转与移动端 ---------------- */

await check('翻转棋盘：a8 跑到右侧，棋子数量不变', async () => {
  await page.click('[data-action="flip"]');
  await wait(200);
  const { a8RightOfH1, pieces } = await page.evaluate(() => {
    const a8 = document.querySelector('[data-sq="a8"]').getBoundingClientRect();
    const h1 = document.querySelector('[data-sq="h1"]').getBoundingClientRect();
    return { a8RightOfH1: a8.left > h1.left, pieces: document.querySelectorAll('.ch-piece').length };
  });
  assert.equal(a8RightOfH1, true);
  assert.equal(pieces, 32, '本局没有吃子，翻转不影响棋子数');
  await page.click('[data-action="flip"]');
  await wait(150);
});

await check('390px 触控落子，无横向溢出', async () => {
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await open('/zh/games/chess/');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
  await tapSquare('d2');
  await tapSquare('d4');
  assert.equal(await count('[data-sq="d4"][data-piece="P"]'), 1);
  assert.equal(await text('.ch-move-row .mv'), 'd4');
});

await check('音效默认开启，落子真的发声；关闭后静音并记住选择', async () => {
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${BASE}/games/chess/`, { waitUntil: 'networkidle2' });
  await wait(260);

  const btn = '[data-role="sound-btn"]';
  assert.equal(await page.$eval(btn, (el) => el.getAttribute('aria-pressed')), 'true', '默认应为开启');

  const before = await audioCount();
  await play('e2', 'e4');
  const after = await audioCount();
  assert.ok(after.osc > before.osc, '落子应当排程振荡器');
  assert.ok(after.buf > before.buf, '落子应当有敲击噪声层');
  assert.equal(after.ctx, 1, '整个对局只应建一个 AudioContext');

  await page.click(btn);
  assert.equal(await page.$eval(btn, (el) => el.getAttribute('aria-pressed')), 'false');
  assert.equal(await page.evaluate(() => localStorage.getItem('toolwild:chess:sound')), '0');
  assert.equal(await page.$eval('.ch-sound', (el) => el.classList.contains('is-muted')), true, '关闭后按钮应有静音样式');

  const silentBefore = await audioCount();
  await play('e7', 'e5');
  const silentAfter = await audioCount();
  assert.equal(silentAfter.osc, silentBefore.osc, '关闭后不应再发声');
  assert.equal(silentAfter.ctx, silentBefore.ctx, '关闭后也不该新建上下文');

  await page.reload({ waitUntil: 'networkidle2' });
  await wait(260);
  assert.equal(
    await page.$eval(btn, (el) => el.getAttribute('aria-pressed')),
    'false',
    '刷新后应记住关闭状态',
  );

  await page.click(btn);
  assert.equal(await page.$eval(btn, (el) => el.getAttribute('aria-pressed')), 'true', '再点一次恢复开启');
});

await check('页面无 JS 异常', async () => {
  assert.deepEqual(jsErrors, []);
});

console.log('');
const failed = results.filter((r) => !r.ok);
console.log(`国际象棋冒烟：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  for (const f of failed) console.log(`  ✗ ${f.name}: ${f.error}`);
}

await browser.close();
server.close();
process.exit(failed.length ? 1 : 0);

/**
 * 棋类游戏浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 * 覆盖：棋盘渲染、选子落子、悔棋、重开、交换先手、棋谱、复制、移动端布局
 * 用法：node scripts/games-smoke.mjs
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 4325;
const DIST = path.resolve('dist');
const BASE = `http://127.0.0.1:${PORT}`;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon',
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
await page.setViewport({ width: 1280, height: 900 });
const ctx = await browser.defaultBrowserContext();
await ctx.overridePermissions(BASE, ['clipboard-read', 'clipboard-write']);

const jsErrors = [];
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));

const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}: ${e.message}`); }
}
const go = async (url) => {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
};
// 点某坐标上的棋子或提示（SVG 里 data-x/data-y）
const clickAt = async (x, y) => {
  await page.click(`.chess-board [data-x="${x}"][data-y="${y}"]`);
};
const countPieces = () => page.$$eval('.chess-piece', (els) => els.length);
const moveCount = () => page.$$eval('.chess-move-row', (els) => els.length);

await check('板块首页与棋盘页可访问', async () => {
  await go('/games/');
  assert(await page.$('.game-card'), '板块首页应有游戏卡片');
  await go('/games/chinese-chess/');
  assert(await page.$('[data-role="board"]'), '棋盘页应有棋盘');
});

await check('初始局面 32 枚棋子、红方先行', async () => {
  await go('/games/chinese-chess/');
  assert.equal(await countPieces(), 32);
  const turn = await page.$eval('[data-role="turn-text"]', (e) => e.textContent);
  assert.ok(turn.includes('Red') || turn.includes('红'), `回合文案异常: ${turn}`);
});

await check('点击红炮出现合法落点提示', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7); // 红炮
  const hints = await page.$$eval('.chess-hint, .chess-hint-capture', (els) => els.length);
  assert.ok(hints > 0, '选中棋子后应有落点提示');
  const selected = await page.$$eval('.chess-piece.is-selected', (els) => els.length);
  assert.equal(selected, 1);
});

await check('落子成功、回合切换、棋谱记录', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7); // 选红炮
  await clickAt(4, 7); // 平到中路
  const turn = await page.$eval('[data-role="turn-text"]', (e) => e.textContent);
  assert.ok(turn.includes('Black') || turn.includes('黑'), `回合未切黑: ${turn}`);
  assert.equal(await moveCount(), 1);
  const san = await page.$eval('.chess-move-row .red', (e) => e.textContent);
  assert.ok(san.length >= 2, `棋谱记法异常: ${san}`);
});

await check('非法走法被拒绝（帅不能出九宫）', async () => {
  await go('/games/chinese-chess/');
  await clickAt(4, 9); // 红帅
  const hint = await page.$(`.chess-hint[data-x="4"][data-y="5"]`);
  assert.equal(hint, null, '帅不应能走到九宫外');
});

await check('悔棋恢复局面', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7);
  await clickAt(4, 7);
  await page.click('[data-action="undo"]');
  assert.equal(await countPieces(), 32);
  assert.equal(await moveCount(), 0);
  const turn = await page.$eval('[data-role="turn-text"]', (e) => e.textContent);
  assert.ok(turn.includes('Red') || turn.includes('红'));
});

await check('重新开始清空棋谱', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7);
  await clickAt(4, 7);
  await page.click('[data-action="restart"]');
  assert.equal(await moveCount(), 0);
  assert.equal(await countPieces(), 32);
});

await check('交换先手后黑方先行', async () => {
  await go('/games/chinese-chess/');
  await page.click('[data-action="swap"]');
  const turn = await page.$eval('[data-role="turn-text"]', (e) => e.textContent);
  assert.ok(turn.includes('Black') || turn.includes('黑'), `交换先手未生效: ${turn}`);
  // 黑方先行：点黑炮(7,2) 应有落点
  await clickAt(7, 2);
  const hints = await page.$$eval('.chess-hint, .chess-hint-capture', (els) => els.length);
  assert.ok(hints > 0, '黑方先手应能选中黑子');
});

await check('复制局面写入剪贴板', async () => {
  await go('/games/chinese-chess/');
  await page.click('[data-action="copy-position"]');
  await new Promise((r) => setTimeout(r, 200));
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(text.includes(' w'), `局面串异常: ${text}`);
});

await check('中文页文案本地化', async () => {
  await go('/zh/games/chinese-chess/');
  const htmlLang = await page.$eval('html', (e) => e.getAttribute('lang'));
  assert.equal(htmlLang, 'zh-CN');
  const turn = await page.$eval('[data-role="turn-text"]', (e) => e.textContent);
  assert.ok(turn.includes('红'), `中文回合文案异常: ${turn}`);
});

await check('移动端无横向溢出', async () => {
  await page.setViewport({ width: 390, height: 844 });
  await go('/games/chinese-chess/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 2, `横向溢出 ${overflow}px`);
  assert.equal(await countPieces(), 32, '移动端棋盘棋子应完整');
  await page.setViewport({ width: 1280, height: 900 });
});

await check('总览页表格渲染', async () => {
  await go('/games/board-games/');
  const rows = await page.$$eval('.game-table tbody tr', (els) => els.length);
  assert.ok(rows >= 4, `对比表行数不足: ${rows}`);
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
  console.log('✓ 全部游戏冒烟测试通过，无 JS 运行时错误');
}

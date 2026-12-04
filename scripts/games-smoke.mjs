/**
 * 棋类游戏浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 * 覆盖：棋盘渲染、选子落子、吃子、人机对弈、悔棋、重开、换边、全屏、棋谱、复制、音效、移动端布局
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
await page.setViewport({ width: 1440, height: 960 });
const ctx = await browser.defaultBrowserContext();
await ctx.overridePermissions(BASE, ['clipboard-read', 'clipboard-write']);

/* 统计真实 Web Audio 调用，证明落子确实排了声音而不只是换了按钮图标 */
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
const go = async (url) => {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
};

/** 按棋盘交点坐标点击（真实鼠标，覆盖触摸/命中逻辑） */
const clickAt = async (x, y) => {
  await page.$eval('[data-role="board"]', (el) => el.scrollIntoView({ block: 'center' }));
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  const s = box.width / 468;
  await page.mouse.click(box.left + 26 + x * 52 * s, box.top + 26 + y * 52 * s);
};

const countPieces = () => page.$$eval('.xq-piece', (els) => els.length);
// 每行记录红黑两步，这里按实际着法计数
const moveCount = () => page.$$eval('.xq-move-row', (rows) => rows.reduce(
  (n, row) => n + [...row.querySelectorAll('.red, .black')].filter((e) => e.textContent.trim()).length, 0,
));
const countHints = () => page.$$eval('.xq-move-dot, .xq-move-capture', (els) => els.length);
const turnText = () => page.$eval('[data-role="turn-text"]', (e) => e.textContent);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const audioCount = () => page.evaluate(() => ({ ...window.__audio }));

await check('板块首页与棋盘页可访问', async () => {
  await go('/games/');
  assert(await page.$('.game-card'), '板块首页应有游戏卡片');
  await go('/games/chinese-chess/');
  assert(await page.$('[data-role="board"]'), '棋盘页应有棋盘');
  assert(await page.$('.xq-bar'), '应有对弈工具栏');
});

await check('初始局面 32 枚棋子、默认人机模式', async () => {
  await go('/games/chinese-chess/');
  assert.equal(await countPieces(), 32);
  const active = await page.$eval('.xq-mode.is-active', (e) => e.getAttribute('data-mode'));
  assert.equal(active, 'ai', '默认应为人机模式');
  assert(await page.$('[data-role="level"]'), '人机模式应显示难度选择');
});

await check('选中红炮出现合法落点提示', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7);
  assert.ok(await countHints() > 0, '选中棋子后应有落点提示');
  const selected = await page.$$eval('.xq-piece.is-selected', (els) => els.length);
  assert.equal(selected, 1);
});

await check('人机对弈：人类落子后电脑应回应', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7);
  await clickAt(4, 7);
  await wait(2600);
  assert.equal(await moveCount(), 2, `电脑未回应，棋谱 ${await moveCount()} 步`);
  const turn = await turnText();
  assert.ok(turn.includes('你') || turn.includes('Your'), `未回到人类回合: ${turn}`);
  assert.equal(await countPieces(), 32);
});

await check('双人模式可以吃子', async () => {
  await go('/games/chinese-chess/');
  await page.click('[data-mode="pvp"]');
  await wait(200);
  await clickAt(0, 6); // 红兵
  await clickAt(0, 5);
  await clickAt(0, 3); // 黑卒
  await clickAt(0, 4);
  await clickAt(0, 5); // 再次选中红兵
  const captures = await page.$$eval('.xq-move-capture', (els) => els.length);
  assert.ok(captures >= 1, '应提示可吃子');
  await clickAt(0, 4);
  await wait(150);
  assert.equal(await countPieces(), 31, '吃子后应剩 31 枚棋子');
  assert.equal(await moveCount(), 3, '棋谱应记录 3 手');
});

await check('人机模式悔棋回到人类回合', async () => {
  await go('/games/chinese-chess/');
  await clickAt(1, 7);
  await clickAt(4, 7);
  await wait(2600);
  assert.equal(await moveCount(), 2);
  await page.click('[data-action="undo"]');
  await wait(300);
  assert.equal(await moveCount(), 0, '应一次撤销双方各一手');
  assert.equal(await countPieces(), 32);
});

await check('重新开始清空棋谱', async () => {
  await go('/games/chinese-chess/');
  await page.click('[data-mode="pvp"]');
  await wait(150);
  await clickAt(1, 7);
  await clickAt(4, 7);
  await page.click('[data-action="restart"]');
  assert.equal(await moveCount(), 0);
  assert.equal(await countPieces(), 32);
});

await check('换边后电脑执红先行', async () => {
  await go('/games/chinese-chess/');
  await page.select('[data-role="side"]', 'black');
  await wait(2600);
  assert.equal(await moveCount(), 1, '电脑应已先行一步');
  const top = await page.$eval('[data-role="top-name"]', (e) => e.textContent);
  assert.ok(top.includes('你') || top.includes('You'), `顶部应为玩家: ${top}`);
});

await check('全屏按钮生效且棋盘变大', async () => {
  await go('/games/chinese-chess/');
  const before = await page.$eval('[data-role="board"]', (el) => el.getBoundingClientRect().width);
  await page.click('[data-action="fullscreen"]');
  await wait(500);
  const active = await page.evaluate(() => {
    const q = document.querySelector('.xq');
    return Boolean(document.fullscreenElement) || q.classList.contains('is-immersive');
  });
  assert.ok(active, '应进入全屏或沉浸模式');
  const after = await page.$eval('[data-role="board"]', (el) => el.getBoundingClientRect().width);
  assert.ok(after > before, `棋盘应放大: ${before} -> ${after}`);
  await page.click('[data-action="fullscreen"]');
  await wait(300);
});

await check('音效默认开启，落子发声；可关闭并记住选择', async () => {
  await go('/games/chinese-chess/');
  await page.click('[data-mode="pvp"]');
  await wait(200);

  const btn = '[data-role="sound-btn"]';
  assert.equal(await page.$eval(btn, (el) => el.getAttribute('aria-pressed')), 'true', '默认应为开启');

  const before = await audioCount();
  await clickAt(7, 7); // 红炮
  await clickAt(4, 7); // 炮二平五
  await wait(120);
  const after = await audioCount();
  assert.ok(after.osc > before.osc, '落子应当排程振荡器');
  assert.ok(after.buf > before.buf, '落子应当有敲击噪声层');
  assert.equal(after.ctx, 1, '整局只应建一个 AudioContext');

  await page.click(btn);
  assert.equal(await page.$eval(btn, (el) => el.getAttribute('aria-pressed')), 'false');
  assert.equal(await page.evaluate(() => localStorage.getItem('toolwild:xiangqi:sound')), '0');
  assert.equal(await page.$eval('.xq-sound', (el) => el.classList.contains('is-muted')), true);

  const silentBefore = await audioCount();
  await clickAt(7, 0); // 黑马
  await clickAt(6, 2);
  await wait(120);
  const silentAfter = await audioCount();
  assert.equal(silentAfter.osc, silentBefore.osc, '关闭后不应再发声');

  await page.click(btn);
  assert.equal(await page.$eval(btn, (el) => el.getAttribute('aria-pressed')), 'true', '恢复开启');
});

await check('复制局面写入剪贴板', async () => {
  await go('/games/chinese-chess/');
  await page.click('[data-action="copy-position"]');
  await wait(250);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(text.includes(' w'), `局面串异常: ${text}`);
});

await check('中文页文案本地化', async () => {
  await go('/zh/games/chinese-chess/');
  const htmlLang = await page.$eval('html', (e) => e.getAttribute('lang'));
  assert.equal(htmlLang, 'zh-CN');
  const turn = await turnText();
  assert.ok(turn.includes('你') || turn.includes('红'), `中文回合文案异常: ${turn}`);
  assert(await page.$('[data-action="fullscreen"]'), '应有全屏按钮');
});

await check('移动端无横向溢出', async () => {
  await page.setViewport({ width: 390, height: 844 });
  await go('/games/chinese-chess/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 2, `横向溢出 ${overflow}px`);
  assert.equal(await countPieces(), 32, '移动端棋盘棋子应完整');
  await page.setViewport({ width: 1440, height: 960 });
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

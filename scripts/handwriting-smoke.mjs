/**
 * 田字格字帖生成器浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 * 覆盖：初始渲染、诗词填充、排版切换、描红三档、拼音开关、格子模板、清空/重置、移动端布局
 * 用法：node scripts/handwriting-smoke.mjs
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const PORT = 4331;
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
await page.setViewport({ width: 1360, height: 1000 });

const jsErrors = [];
let fontStatus = 0;
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));
page.on('response', (res) => {
  if (res.url().endsWith('.woff2')) fontStatus = res.status();
});

let passed = 0;
const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); passed++; results.push(`  ✓ ${name}`); }
  catch (e) { results.push(`  ✗ ${name}: ${e.message}`); }
}

const URL = `${BASE}/zh/tools/chinese-handwriting-worksheet/`;
await page.goto(URL, { waitUntil: 'networkidle2' });

await check('初始渲染：空内容显示空提示，0 页', async () => {
  const hidden = await page.$eval('[data-role="empty"]', (e) => e.hidden);
  assert.equal(hidden, false);
  const pages = await page.$$eval('.hw-page', (els) => els.length);
  assert.equal(pages, 0);
});

await check('内容模式为 3 项（自由/姓名/空白）', async () => {
  const n = await page.$$eval('[data-role="mode"]', (els) => els.length);
  assert.equal(n, 3);
});

await check('排版为 2 项（逐字/连续），描红为 3 档', async () => {
  assert.equal(await page.$$eval('[data-role="compose"]', (e) => e.length), 2);
  assert.equal(await page.$$eval('[data-role="trace"]', (e) => e.length), 3);
});

await check('诗词快捷填充：6 个预设按钮', async () => {
  assert.equal(await page.$$eval('[data-preset]', (e) => e.length), 6);
});

await check('一年级常用字 41 字且包含「天土地」', async () => {
  await page.click('[data-preset="grade1"]');
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(() => ({
    text: document.querySelector('[data-role="input"]').value,
    filled: [...document.querySelectorAll('.hw-page:first-child .hw-glyph')].filter((e) => e.textContent).length,
  }));
  assert.equal(Array.from(r.text).length, 41);
  assert.equal(r.filled, 41);
  assert.ok(r.text.includes('天土地'));
});

await check('点静夜思：填入 20 字，切到原文连续，渲染 1 页', async () => {
  await page.click('[data-preset="jingyesi"]');
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 100));
  const val = await page.$eval('[data-role="input"]', (e) => e.value);
  assert.equal(Array.from(val).length, 20);
  const compose = await page.$eval('[data-role="compose"]:checked', (e) => e.value);
  assert.equal(compose, 'passage');
  const pages = await page.$$eval('.hw-page', (els) => els.length);
  assert.equal(pages, 1);
});

await check('自托管楷体加载成功且实际用于字格', async () => {
  assert.equal(fontStatus, 200, `字体响应应为 200，实际 ${fontStatus}`);
  const r = await page.evaluate(() => ({
    loaded: document.fonts.check('11mm "ToolWild WenKai"', '大小上下'),
    family: getComputedStyle(document.querySelector('.hw-glyph')).fontFamily,
  }));
  assert.equal(r.loaded, true);
  assert.ok(r.family.includes('ToolWild WenKai'));
});

await check('每页固定 150 格（10 列 × 15 行）', async () => {
  const perPage = await page.$$eval('.hw-page:first-child .hw-cell', (els) => els.length);
  assert.equal(perPage, 150);
});

await check('格子之间带 2mm 间距', async () => {
  const gap = await page.$eval('.hw-page', (e) => getComputedStyle(e).columnGap);
  const px = parseFloat(gap);
  assert.ok(px > 0, `gap 应大于 0，实际 ${gap}`);
  // 2mm ≈ 7.56px @96dpi
  assert.ok(Math.abs(px - 7.56) < 2, `gap 应约 2mm(7.56px)，实际 ${gap}`);
});

await check('逐字练习：每字书写一次（无重复控件）', async () => {
  assert.equal(await page.$$eval('[data-role="repeat"]', (e) => e.length), 0);
  await page.click('[data-role="compose"][value="char"]');
  await new Promise((r) => setTimeout(r, 200));
  const filled = await page.$$eval('.hw-page:first-child .hw-glyph', (els) => els.filter((e) => e.textContent).length);
  assert.equal(filled, 20); // 20 字，每字一次
});

await check('描红全文描红：所有非空字为浅灰', async () => {
  await page.click('[data-role="trace"][value="trace"]');
  await new Promise((r) => setTimeout(r, 200));
  const traced = await page.$$eval('.hw-glyph[data-trace="true"]', (els) => els.length);
  assert.ok(traced > 0);
});

await check('描红全文示范：无浅灰字', async () => {
  await page.click('[data-role="trace"][value="demo"]');
  await new Promise((r) => setTimeout(r, 200));
  const traced = await page.$$eval('.hw-glyph[data-trace="true"]', (els) => els.length);
  assert.equal(traced, 0);
});

await check('拼音开关：开启后出现拼音元素', async () => {
  await page.click('[data-role="pinyin"][value="on"]');
  await new Promise((r) => setTimeout(r, 500));
  const py = await page.$$eval('.hw-pinyin', (els) => els.length);
  assert.ok(py > 0);
  await page.click('[data-role="pinyin"][value="off"]');
  await new Promise((r) => setTimeout(r, 200));
});

await check('格子模板切换：米字格 data-grid=mi', async () => {
  await page.click('[data-role="grid"][value="mi"]');
  await new Promise((r) => setTimeout(r, 200));
  const n = await page.$$eval('.hw-cell[data-grid="mi"]', (els) => els.length);
  assert.ok(n > 0);
});

await check('清空：恢复空提示', async () => {
  await page.click('[data-role="clear"]');
  await new Promise((r) => setTimeout(r, 200));
  const pages = await page.$$eval('.hw-page', (els) => els.length);
  assert.equal(pages, 0);
});

await check('空白练习纸：生成 2 页且全为空格', async () => {
  await page.click('[data-role="mode"][value="blank"]');
  await new Promise((r) => setTimeout(r, 200));
  const pages = await page.$$eval('.hw-page', (els) => els.length);
  assert.equal(pages, 2);
  const filled = await page.$$eval('.hw-glyph', (els) => els.filter((e) => e.textContent).length);
  assert.equal(filled, 0);
});

await check('重置：回到自由文本 + 逐字练习 + 田字格', async () => {
  await page.click('[data-role="reset"]');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await page.$eval('[data-role="mode"]:checked', (e) => e.value), 'free');
  assert.equal(await page.$eval('[data-role="compose"]:checked', (e) => e.value), 'char');
  assert.equal(await page.$eval('[data-role="grid"]:checked', (e) => e.value), 'tian');
});

await check('移动端无横向溢出', async () => {
  await page.setViewport({ width: 390, height: 844 });
  await page.click('[data-preset="grade1"]');
  await new Promise((r) => setTimeout(r, 200));
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(r.sw <= r.cw + 2, `scrollWidth ${r.sw} > clientWidth ${r.cw}`);
});

await check('无 JS 运行时错误', async () => {
  assert.deepEqual(jsErrors, []);
});

console.log(results.join('\n'));
console.log(`\n通过 ${passed}/${results.length} 项`);
if (passed !== results.length || jsErrors.length) {
  console.log('JS 错误：', jsErrors);
  await browser.close(); server.close();
  process.exit(1);
}
await browser.close();
server.close();
console.log('✓ 全部字帖冒烟测试通过');

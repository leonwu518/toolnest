/**
 * 在线翻译工具浏览器冒烟测试
 *
 * 覆盖：SEO 元信息、独立 sitemap、未配置时的不可用提示（不伪造译文）、
 * 字数统计、语言切换、交换、清空、已配置时的翻译渲染、历史持久化、移动端布局。
 *
 * 供应商由本地桩模拟，仅用于验证前端行为；接口安全与供应商调用由
 * tests/translator.test.js 覆盖。
 *
 * 用法：node scripts/translator-smoke.mjs（需先 npm run build）
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../src/data/translator-languages.js';

const PORT = 4327;
const DIST = path.resolve('dist');
const BASE = `http://127.0.0.1:${PORT}`;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

let apiMode = 'off'; // off | ok | rate

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, BASE);

  if (url.pathname === '/__mode') {
    apiMode = url.searchParams.get('v') || 'off';
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(apiMode);
    return;
  }

  if (url.pathname === '/api/translate') {
    const configured = apiMode !== 'off';
    if (req.method === 'GET') {
      return json(res, 200, {
        ok: true,
        configured,
        provider: configured ? 'deepl' : null,
        providerLabel: configured ? 'DeepL' : null,
        maxChars: 5000,
        rateLimit: { requests: 30, windowSeconds: 600 },
        languages: configured
          ? [{ code: 'en', en: 'English', zh: '英语' }, { code: 'zh', en: 'Chinese (Simplified)', zh: '简体中文' }, { code: 'es', en: 'Spanish', zh: '西班牙语' }]
          : LANGUAGES.map((l) => ({ code: l.code, en: l.en, zh: l.zh })),
      });
    }
    if (apiMode === 'off') return json(res, 503, { ok: false, error: 'not_configured' });
    if (apiMode === 'rate') return json(res, 429, { ok: false, error: 'rate_limited', retryAfter: 30 });
    return json(res, 200, {
      ok: true, translation: '你好，世界。', detectedSource: 'en',
      source: 'auto', target: 'zh', provider: 'deepl', chars: 13,
    });
  }

  let pathname = decodeURIComponent(url.pathname);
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

const jsErrors = [];
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const text = m.text();
  // 静态预览下 /api 的 404/503 属于预期；GA 的 CSP 拦截是既有问题，不在本工具范围
  if (/\/api\/translate/.test(text) || /Failed to load resource/.test(text)) return;
  if (/doubleclick|google-analytics/.test(text)) return;
  jsErrors.push(`[console ${current}] ${text}`);
});

const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); results.push(true); console.log(`  ✓ ${name}`); }
  catch (e) { results.push(false); console.log(`  ✗ ${name}: ${e.message}`); }
}
const go = async (pathname) => {
  await page.goto(`${BASE}${pathname}`, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 350));
};
const ev = (fn) => page.evaluate(fn);

console.log('\n翻译工具冒烟测试\n');

await check('英文页 200 且 Title/Description 与需求一致', async () => {
  const res = await fetch(`${BASE}/tools/translator/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<title>Free Online Translator - Translate Text Without Ads \| ToolWild<\/title>/);
  assert.match(html, /Simple, fast and ad-free translation with multiple language support/);
  assert.match(html, /<html lang="en"/);
});

await check('中文页独立标题与 canonical', async () => {
  const res = await fetch(`${BASE}/zh/tools/translator/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /免费在线翻译/);
  assert.match(html, /rel="canonical" href="https:\/\/www\.toolwild\.com\/zh\/tools\/translator\/"/);
  assert.match(html, /hreflang="x-default"/);
});

await check('独立 sitemap 与 robots 引用', async () => {
  const sm = await (await fetch(`${BASE}/sitemap-translator.xml`)).text();
  assert.match(sm, /\/tools\/translator\//);
  assert.match(sm, /\/zh\/tools\/translator\//);
  const robots = await (await fetch(`${BASE}/robots.txt`)).text();
  assert.match(robots, /sitemap-translator\.xml/);
});

await check('未配置时明确提示不可用且按钮禁用', async () => {
  apiMode = 'off';
  await go('/zh/tools/translator/');
  const s = await ev(() => ({
    notice: !document.querySelector('[data-role="notice"]').hidden,
    title: document.querySelector('[data-role="notice-title"]').textContent,
    disabled: document.querySelector('[data-role="translate"]').disabled,
    out: document.querySelector('[data-role="output"]').textContent.trim(),
  }));
  assert.equal(s.notice, true);
  assert.match(s.title, /暂不可用/);
  assert.equal(s.disabled, true);
  assert.equal(s.out, '译文会显示在这里');
});

await check('未配置时不会凭空生成译文', async () => {
  await page.click('[data-role="input"]');
  await page.type('[data-role="input"]', 'Hello');
  await page.click('[data-role="translate"]').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const out = await ev(() => document.querySelector('[data-role="output"]').textContent.trim());
  assert.equal(out, '译文会显示在这里');
});

await check('字数统计与语言检测随输入更新', async () => {
  await page.click('[data-role="clear"]');
  await page.click('[data-role="input"]');
  await page.type('[data-role="input"]', 'Hello world');
  const s = await ev(() => ({
    count: document.querySelector('[data-role="count"]').textContent,
    detected: document.querySelector('[data-role="detected"]').textContent,
  }));
  assert.match(s.count, /^11 \/ 5,000$/);
  assert.match(s.detected, /英语/);
});

await check('源语言手动选择后不再显示自动检测', async () => {
  await page.select('[data-role="source-lang"]', 'en');
  await new Promise((r) => setTimeout(r, 150));
  const detected = await ev(() => document.querySelector('[data-role="detected"]').textContent.trim());
  assert.equal(detected, '');
});

await check('交换语言会互换源/目标', async () => {
  await page.select('[data-role="source-lang"]', 'auto');
  await page.select('[data-role="target-lang"]', 'zh');
  await page.click('[data-role="swap"]');
  await new Promise((r) => setTimeout(r, 150));
  const s = await ev(() => ({
    source: document.querySelector('[data-role="source-lang"]').value,
    target: document.querySelector('[data-role="target-lang"]').value,
  }));
  assert.equal(s.source, 'zh');
  assert.equal(s.target, 'en');
});

await check('清空会去掉输入与结果', async () => {
  await page.click('[data-role="clear"]');
  const s = await ev(() => ({
    input: document.querySelector('[data-role="input"]').value,
    count: document.querySelector('[data-role="count"]').textContent,
    out: document.querySelector('[data-role="output"]').textContent.trim(),
  }));
  assert.equal(s.input, '');
  assert.match(s.count, /^0 \/ 5,000$/);
  assert.equal(s.out, '译文会显示在这里');
});

await check('已配置时按服务商过滤语言并启用按钮', async () => {
  apiMode = 'on';
  await go('/zh/tools/translator/');
  const s = await ev(() => ({
    notice: document.querySelector('[data-role="notice"]').hidden,
    disabled: document.querySelector('[data-role="translate"]').disabled,
    options: document.querySelector('[data-role="source-lang"]').options.length,
  }));
  assert.equal(s.notice, true);
  assert.equal(s.disabled, false);
  assert.equal(s.options, 4); // auto + en + zh + es
});

await check('翻译成功：译文、字符数、检测语言与历史', async () => {
  await page.click('[data-role="input"]');
  await page.type('[data-role="input"]', 'Hello world');
  await page.click('[data-role="translate"]');
  await new Promise((r) => setTimeout(r, 500));
  const s = await ev(() => ({
    out: document.querySelector('[data-role="output"]').textContent.trim(),
    meta: document.querySelector('[data-role="meta"]').textContent,
    copyDisabled: document.querySelector('[data-role="copy"]').disabled,
    history: document.querySelectorAll('.tr-history-item').length,
    detected: document.querySelector('[data-role="detected"]').textContent,
  }));
  assert.equal(s.out, '你好，世界。');
  assert.match(s.meta, /DeepL/);
  assert.equal(s.copyDisabled, false);
  assert.equal(s.history, 1);
  assert.match(s.detected, /英语/);
});

await check('复制按钮给出成功反馈', async () => {
  await page.click('[data-role="copy"]');
  await new Promise((r) => setTimeout(r, 250));
  const toast = await ev(() => document.getElementById('toast-host').textContent.trim());
  assert.match(toast, /已复制/);
});

await check('历史记录在刷新后保留，点击可恢复', async () => {
  await page.reload({ waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 400));
  const count = await ev(() => document.querySelectorAll('.tr-history-item').length);
  assert.equal(count, 1);
  await page.click('.tr-history-load');
  await new Promise((r) => setTimeout(r, 200));
  const s = await ev(() => ({
    input: document.querySelector('[data-role="input"]').value,
    out: document.querySelector('[data-role="output"]').textContent.trim(),
  }));
  assert.equal(s.input, 'Hello world');
  assert.equal(s.out, '你好，世界。');
});

await check('接口 429 时给出限流提示且不显示译文', async () => {
  apiMode = 'rate';
  await page.click('[data-role="clear"]');
  await page.type('[data-role="input"]', 'Hello');
  await page.click('[data-role="translate"]');
  await new Promise((r) => setTimeout(r, 400));
  const s = await ev(() => ({
    err: document.querySelector('[data-role="error"]').textContent,
    out: document.querySelector('[data-role="output"]').textContent.trim(),
    hidden: document.querySelector('[data-role="error"]').hidden,
  }));
  assert.equal(s.hidden, false);
  assert.match(s.err, /过于频繁/);
  assert.equal(s.out, '译文会显示在这里');
  apiMode = 'on';
});

await check('移动端单栏堆叠且无横向溢出', async () => {
  await page.setViewport({ width: 390, height: 844 });
  await go('/zh/tools/translator/');
  const s = await ev(() => ({
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    cols: getComputedStyle(document.querySelector('.tr-panes')).gridTemplateColumns.split(' ').length,
    btnWidth: document.querySelector('[data-role="translate"]').getBoundingClientRect().width,
    barWidth: document.querySelector('.tr-bar').getBoundingClientRect().width,
  }));
  assert.equal(s.overflow, false);
  assert.equal(s.cols, 1);
  assert.ok(s.btnWidth > s.barWidth * 0.8, '翻译按钮应占满工具栏宽度');
});

await check('页面无 JS 异常', async () => {
  assert.deepEqual(jsErrors, []);
});

await browser.close();
server.close();

const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} 通过\n`);
process.exit(passed === results.length ? 0 : 1);

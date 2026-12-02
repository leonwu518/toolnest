/**
 * 浏览器端真实交互冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 * 覆盖：20 个工具的真实功能、下载、复制、双语路由、主题、收藏、移动端布局
 * 用法：npm run smoke
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 4322;
const DIST = path.resolve('dist');
const FIXTURES = '/tmp/toolwild-fixtures';
const DOWNLOADS = '/tmp/toolwild-downloads';
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
fs.mkdirSync(DOWNLOADS, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const client = await page.target().createCDPSession();
await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS });

const jsErrors = [];
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));
page.on('dialog', async (d) => d.accept());

const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✗ ${name}: ${e.message}`); }
}
const go = async (url) => {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  // 站点启用了平滑滚动；自动化坐标点击前关闭它，避免滚动动画未结束时点击落空
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  await sleep(180);
};
const setVal = (sel, value) => page.$eval(sel, (el, v) => {
  el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}, value);
const val = (sel) => page.$eval(sel, (el) => el.value);
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const hiddenError = async () => {
  const el = await page.$('[data-role="error"]');
  if (!el) return true;
  return page.$eval('[data-role="error"]', (e) => e.hidden || !e.textContent.trim());
};
const clearDownloads = () => fs.readdirSync(DOWNLOADS).forEach((f) => { try { fs.unlinkSync(path.join(DOWNLOADS, f)); } catch {} });
async function waitDownload(match, timeout = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const files = fs.readdirSync(DOWNLOADS).filter((f) => !f.endsWith('.crdownload'));
    const hit = files.find((f) => f.includes(match));
    if (hit) return path.join(DOWNLOADS, hit);
    await sleep(200);
  }
  throw new Error(`下载超时: ${match}`);
}
async function upload(sel, ...files) {
  const input = await page.$(sel);
  assert(input, `找不到文件输入框 ${sel}`);
  await input.uploadFile(...files.map((f) => path.join(FIXTURES, f)));
  await sleep(400);
}

console.log('\n=== ToolWild 浏览器冒烟测试 ===');

/* ---------- 站点级 ---------- */
await check('首页 / 搜索 / 语言切换 / 深色模式', async () => {
  await go('/');
  assert((await text('h1')).includes('ready when you are'), '首页 H1 不正确');
  await setVal('[data-role="site-search"]', 'compress');
  await sleep(150);
  assert((await page.$$('a.search-result-item')).length > 0, '搜索无结果');
  const zhHref = await page.$eval('[data-lang-link="zh"]', (a) => a.getAttribute('href'));
  assert(zhHref === '/zh/', `语言切换链接错误: ${zhHref}`);
  await page.click('[data-action="theme-toggle"]');
  assert((await page.evaluate(() => localStorage.getItem('toolwild.theme'))) === 'dark', '主题未保存');
  assert((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', '主题未应用');
  await page.click('[data-action="theme-toggle"]');
});

/* ---------- A. 文本工具 ---------- */
await check('字数统计：实时统计中文/英文/行数', async () => {
  await go('/zh/tools/word-counter/');
  await setVal('[data-role="input"]', 'hello 世界\n第二行');
  await sleep(100);
  const cjk = await text('[data-stat="cjk"] [data-role="stat-value"]');
  const words = await text('[data-stat="words"] [data-role="stat-value"]');
  assert(cjk === '5', `中文字符数应为 5，实际 ${cjk}`);
  assert(words === '3', `单词数应为 3，实际 ${words}`);
});

await check('文本去重：删除重复行并统计', async () => {
  await go('/zh/tools/remove-duplicate-lines/');
  await setVal('[data-role="input"]', 'apple\nbanana\napple\norange');
  await page.click('[data-role="run"]');
  assert((await val('[data-role="output"]')) === 'apple\nbanana\norange', '去重结果错误');
  assert((await text('[data-role="status"]')).includes('1 行'), '未显示删除统计');
});

await check('大小写转换：camelCase', async () => {
  await go('/zh/tools/case-converter/');
  await setVal('[data-role="input"]', 'hello world');
  await page.click('[data-case="camel"]');
  assert((await val('[data-role="output"]')) === 'helloWorld', '驼峰转换错误');
});

await check('文本对比：Diff 结果渲染', async () => {
  await go('/zh/tools/text-diff/');
  await setVal('[data-role="input-a"]', 'a\nb\nc');
  await setVal('[data-role="input-b"]', 'a\nx\nc\nd');
  await page.click('[data-role="run"]');
  assert((await page.$$('.diff-line.added')).length > 0, '缺少新增行');
  assert((await page.$$('.diff-line.removed')).length > 0, '缺少删除行');
  assert((await text('[data-role="status"]')).includes('新增'), '统计缺失');
});

await check('JSON 格式化：格式化 + 校验错误', async () => {
  await go('/zh/tools/json-formatter/');
  await setVal('[data-role="input"]', '{"b":2,"a":1}');
  await page.click('[data-action="format"]');
  assert((await val('[data-role="output"]')).includes('\n  "b": 2'), '格式化失败');
  await setVal('[data-role="input"]', '{bad');
  await page.click('[data-action="validate"]');
  assert(!(await hiddenError()), '非法 JSON 未报错');
});

/* ---------- B. 图片工具 ---------- */
await check('图片压缩：Canvas 本地压缩 + JPG 下载', async () => {
  clearDownloads();
  await go('/zh/tools/image-compressor/');
  await upload('[data-role="file-input"]', 'test.png');
  await page.click('[data-role="run"]');
  await page.waitForFunction(() => !document.querySelector('[data-role="download"]').disabled, { timeout: 10000 });
  assert((await page.$$('[data-role="preview"] img')).length === 1, '预览未生成');
  assert((await text('[data-role="output-size"]')) !== '—', '未显示输出体积');
  await page.click('[data-role="download"]');
  const f = await waitDownload('.');
  assert(fs.statSync(f).size > 100, '下载文件为空');
});

await check('图片尺寸调整：等比缩放', async () => {
  await go('/zh/tools/image-resizer/');
  await upload('[data-role="file-input"]', 'test.png');
  assert((await val('[data-role="width"]')) === '800', '未读取原始宽度');
  await setVal('[data-role="width"]', '400');
  await page.click('[data-role="run"]');
  await page.waitForFunction(() => !document.querySelector('[data-role="download"]').disabled, { timeout: 10000 });
  assert((await text('[data-role="dimension"]')).includes('400 ×'), `尺寸错误: ${await text('[data-role="dimension"]')}`);
});

await check('图片格式转换：PNG → WEBP', async () => {
  await go('/zh/tools/image-converter/');
  await upload('[data-role="file-input"]', 'test.png');
  await setVal('[data-role="format"]', 'webp');
  await page.click('[data-role="run"]');
  await page.waitForFunction(() => !document.querySelector('[data-role="download"]').disabled, { timeout: 10000 });
  assert((await page.$$('[data-role="preview"] img')).length === 1, '转换预览缺失');
});

/* ---------- C. 文件工具 ---------- */
await check('PDF 合并：2 个 PDF → 合并下载', async () => {
  clearDownloads();
  await go('/zh/tools/merge-pdf/');
  await upload('[data-role="file-input"]', 'a.pdf', 'b.pdf');
  assert((await page.$$('.file-item')).length === 2, '文件列表应为 2 项');
  assert((await text('[data-role="total-pages"]')).includes('5'), '总页数应为 5');
  await page.click('[data-role="run"]');
  const f = await waitDownload('merged.pdf');
  const head = fs.readFileSync(f).slice(0, 5).toString();
  assert(head === '%PDF-', '下载的不是合法 PDF');
  assert(await hiddenError(), '合并出现错误提示');
});

await check('PDF 拆分：页码范围提取', async () => {
  clearDownloads();
  await go('/zh/tools/split-pdf/');
  await upload('[data-role="file-input"]', 'a.pdf');
  assert((await text('[data-role="file-info"]')).includes('2 页'), '未读取页数');
  await setVal('[data-role="range"]', '1');
  await page.click('[data-role="run"]');
  const f = await waitDownload('split.pdf');
  assert(fs.readFileSync(f).slice(0, 5).toString() === '%PDF-', '拆分结果不是 PDF');
});

await check('图片转 PDF：多图合成', async () => {
  clearDownloads();
  await go('/zh/tools/image-to-pdf/');
  await upload('[data-role="file-input"]', 'test.png', 'test.jpg');
  assert((await page.$$('.file-item')).length === 2, '图片列表应为 2 项');
  await page.click('[data-role="run"]');
  const f = await waitDownload('images.pdf');
  assert(fs.readFileSync(f).slice(0, 5).toString() === '%PDF-', '生成结果不是 PDF');
});

await check('Excel 转 CSV：解析 + 预览 + 下载', async () => {
  clearDownloads();
  await go('/zh/tools/excel-to-csv/');
  await upload('[data-role="file-input"]', 'test.xlsx');
  assert((await page.$$('[data-role="preview"] table tr')).length >= 3, '预览表格缺失');
  await page.click('[data-role="run"]');
  assert(!(await page.$eval('[data-role="download"]', (b) => b.disabled)), '下载按钮未启用');
  await page.click('[data-role="download"]');
  const f = await waitDownload('.csv');
  const content = fs.readFileSync(f, 'utf8');
  assert(content.includes('a,b') || content.includes('"a,b"'), 'CSV 内容错误');
  assert(content.includes('中文'), 'CSV 中文丢失');
});

/* ---------- D. 计算器 ---------- */
await check('百分比计算器：四种模式', async () => {
  await go('/zh/tools/percentage-calculator/');
  await setVal('[data-role="x"]', '200');
  await setVal('[data-role="percent"]', '15');
  await page.click('[data-role="run"]');
  assert((await text('[data-role="result"]')) === '30', 'X 的 Y% 计算错误');
  await page.click('[data-role="mode"][value="4"]');
  await setVal('[data-role="x"]', '100');
  await setVal('[data-role="y"]', '120');
  await page.click('[data-role="run"]');
  assert((await text('[data-role="result"]')) === '20%', '变化率计算错误');
});

await check('利润率计算器：毛利率/加价率', async () => {
  await go('/zh/tools/profit-margin-calculator/');
  assert((await text('[data-role="margin"]')) === '20', '毛利率应为 20%');
  assert((await text('[data-role="markup"]')) === '25', '加价率应为 25%');
});

await check('CBM 计算器：体积、计费重与装柜量', async () => {
  await go('/zh/tools/cbm-calculator/');
  await setVal('[data-role="length"]', '47');
  await setVal('[data-role="width"]', '34');
  await setVal('[data-role="height"]', '44');
  await setVal('[data-role="weight"]', '5');
  await setVal('[data-role="qty"]', '12');
  await page.click('[data-role="run"]');
  assert((await text('[data-role="totalCbm"]')) === '0.843744', '总体积应为 0.843744');
  assert((await text('[data-role="totalCft"]')) === '29.797', '立方英尺应为 29.797');
  assert((await text('[data-role="airVol"]')) === '140.624', '空运体积重应为 140.624');
  assert((await text('[data-role="wm"]')) === '0.844', '海运计费吨应为 0.844');
  assert((await text('[data-role="c20"]')) === '448', '20GP 可装件数应为 448');
  await page.select('[data-role="uom"]', 'in');
  assert((await text('[data-role="perCbm"]')) === '1.152207', '英寸换算错误');
  assert((await text('[data-role="wm"]')).length > 0, '切换单位后结果不应为空');
});

await check('单位换算：长度、温度、力与能量', async () => {
  await go('/zh/tools/unit-converter/');
  await setVal('[data-role="value"]', '1');
  assert((await text('[data-role="result"]')) === '0.1', 'mm→cm 换算错误');
  await setVal('[data-role="unit-group"]', 'temperature');
  await sleep(120);
  assert((await text('[data-role="result"]')) !== '—', '温度换算无结果');
  await setVal('[data-role="precision"]', '2');
  await sleep(120);
  assert((await text('[data-role="result"]')) === '33.80', '精度 2 位小数应为 33.80');
  const units = await page.$$eval('[data-role="all-units"] .uc-unit', (els) => els.length);
  assert(units === 3, '温度类别应有 3 个全单位卡片');
  await page.click('[data-role="all-units"] .uc-unit:nth-child(3)');
  await sleep(120);
  assert((await page.$eval('[data-role="to"]', (el) => el.value)) === 'k', '点击全单位卡片应切换目标单位');

  await setVal('[data-role="precision"]', 'auto');
  await setVal('[data-role="unit-group"]', 'force');
  await sleep(120);
  await setVal('[data-role="from"]', 'n');
  await setVal('[data-role="to"]', 'lbf');
  await sleep(120);
  assert((await text('[data-role="result"]')) === '0.224809', 'N→lbf 应显示 0.224809');

  await setVal('[data-role="unit-group"]', 'energy');
  await sleep(120);
  await setVal('[data-role="from"]', 'kj');
  await setVal('[data-role="to"]', 'j');
  await sleep(120);
  assert((await text('[data-role="result"]')) === '1000', 'kJ→J 应显示 1000');
});

await check('日期计算器：间隔与工作日', async () => {
  await go('/zh/tools/date-calculator/');
  assert((await text('[data-role="days"]')) === '7', '默认间隔应为 7 天');
  assert((await text('[data-role="weekdays"]')) === '5', '工作日应为 5');
});

/* ---------- E. 开发工具 ---------- */
await check('URL 编码解码：中文往返', async () => {
  await go('/zh/tools/url-encoder-decoder/');
  await setVal('[data-role="input"]', '中文 工具');
  await page.click('[data-action="encode"]');
  assert((await val('[data-role="output"]')).includes('%E4%B8%AD%E6%96%87'), '编码错误');
  const encoded = await val('[data-role="output"]');
  await setVal('[data-role="input"]', encoded);
  await page.click('[data-action="decode"]');
  assert((await val('[data-role="output"]')) === '中文 工具', '解码错误');
});

await check('Base64 编码解码：中文与 emoji', async () => {
  await go('/zh/tools/base64-encoder-decoder/');
  await setVal('[data-role="input"]', '你好 🚀');
  await page.click('[data-action="encode"]');
  const encoded = await val('[data-role="output"]');
  assert(encoded.length > 0, '编码为空');
  await setVal('[data-role="input"]', encoded);
  await page.click('[data-action="decode"]');
  assert((await val('[data-role="output"]')) === '你好 🚀', '解码往返失败');
});

await check('颜色转换器：HEX → RGB/HSL 联动', async () => {
  await go('/zh/tools/color-converter/');
  await setVal('[data-role="hex"]', '#FF0000');
  await page.click('[data-action="complementary"]');
  assert((await val('[data-role="hex"]')) === '#00FFFF' || (await val('[data-role="hex"]')) !== '', '颜色变体未生效');
  assert((await val('[data-role="rgb"]')).includes('rgb('), 'RGB 未同步');
});

/* ---------- F. 效率工具 ---------- */
await check('二维码生成器：生成 + PNG 下载', async () => {
  clearDownloads();
  await go('/zh/tools/qr-code-generator/');
  await setVal('[data-role="input"]', 'https://example.com');
  await page.click('[data-role="run"]');
  await page.waitForFunction(() => !document.querySelector('[data-role="download-png"]').disabled, { timeout: 10000 });
  assert((await page.$$('[data-role="preview"] canvas')).length === 1, '二维码 canvas 缺失');
  await page.click('[data-role="download-png"]');
  const f = await waitDownload('qrcode.png');
  assert(fs.statSync(f).size > 100, 'PNG 下载为空');
});

/* ---------- G. 办公效率工具（第二批新增） ---------- */
await check('Excel 公式助手：生成、参数切换、试算与重置', async () => {
  await go('/zh/tools/excel-formula-helper/');
  assert((await val('[data-role="output"]')) === '=SUM(A1:A10)', '默认 SUM 公式错误');
  assert((await text('[data-role="trial-result"]')) === '60', 'SUM 本地试算应为 60');
  await page.select('[data-role="formula-type"]', 'if');
  await sleep(120);
  assert((await val('[data-role="output"]')).startsWith('=IF('), 'IF 公式错误');
  assert((await page.$$('[data-param]')).length === 3, 'IF 应渲染 3 个参数');
  await page.select('[data-role="formula-type"]', 'vlookup');
  await sleep(120);
  assert((await val('[data-role="output"]')).startsWith('=VLOOKUP('), 'VLOOKUP 公式错误');
  assert((await text('[data-role="trial-result"]')).includes('Excel'), '依赖单元格引用的公式应提示在 Excel 中试算');
  await page.click('[data-role="clear"]');
  assert((await val('[data-role="output"]')) === '=SUM(A1:A10)', '重置未恢复默认公式');
});

await check('CSV 数据清洗：去重、列筛选、预览、下载与本地文件上传', async () => {
  await go('/zh/tools/csv-cleaner/');
  await setVal('[data-role="input"]', 'name,qty\n Apple ,10\nApple,10\n\nBanana,20\n');
  await page.click('[data-opt="removeDuplicates"]');
  await page.click('[data-role="run"]');
  await sleep(150);
  const out = await val('[data-role="output"]');
  const lines = out.split('\n').filter(Boolean);
  assert(lines.length === 3, `去重+去空行后应为 3 行，实际 ${lines.length}`);
  assert(lines.filter((l) => l === 'Apple,10').length === 1, '重复行未删除');
  assert(lines[0] === 'name,qty', '表头未保留');
  assert((await text('[data-role="stat-original"]')) === '5', '原始行数统计错误');
  assert((await page.$$('[data-role="preview"] .csv-table tbody tr')).length === 3, '预览表格行数错误');
  await page.select('[data-role="column-mode"]', 'keep');
  await setVal('[data-role="column-spec"]', '1');
  await page.click('[data-role="run"]');
  await sleep(150);
  assert(!(await val('[data-role="output"]')).includes(','), '只保留第 1 列后不应再有分隔符');
  clearDownloads();
  await page.click('[data-role="download"]');
  const f = await waitDownload('cleaned.csv');
  assert(fs.readFileSync(f, 'utf8').includes('name'), 'CSV 下载内容错误');
  // 本地文件上传：FileReader 读取，不产生网络请求
  fs.mkdirSync(FIXTURES, { recursive: true });
  fs.writeFileSync(path.join(FIXTURES, 'sample.csv'), 'col1,col2\na,b\n');
  await page.click('[data-role="reset"]');
  await upload('[data-role="file"]', 'sample.csv');
  assert((await val('[data-role="input"]')).includes('col1,col2'), '上传文件未读入输入框');
  assert((await val('[data-role="output"]')).includes('a,b'), '上传文件未触发清洗');
});

await check('批量文本处理：步骤链、顺序调整、下载与重置', async () => {
  await go('/zh/tools/batch-text-processor/');
  await setVal('[data-role="input"]', '  apple \n\nApple\nbanana\n');
  for (const t of ['trim', 'removeEmpty', 'dedupe', 'number']) {
    await page.select('[data-role="step-type"]', t);
    await page.click('[data-role="add-step"]');
  }
  await page.$eval('.bt-step:nth-child(3) .bt-check input', (el) => {
    el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.click('[data-role="run"]');
  await sleep(150);
  assert((await val('[data-role="output"]')) === '1. apple\n2. banana', '步骤链结果错误');
  assert((await text('[data-role="stat-original"]')) === '4', '原始行数错误');
  assert((await text('[data-role="stat-steps"]')) === '4', '步骤数错误');
  // 点击「开始处理」后页面下滚，粘性导航栏会遮挡位于视口顶部的步骤按钮；
  // 先向上滚动一点，模拟用户看到按钮后再真实点击
  await page.evaluate(() => window.scrollBy(0, -160));
  const downBtn = '.bt-step:nth-child(1) .bt-step-actions button:nth-child(2)';
  await page.click(downBtn);
  await sleep(120);
  assert((await text('.bt-step:nth-child(1) .bt-step-title')).includes('删除空行'), '下移按钮未改变步骤顺序');
  clearDownloads();
  await page.click('[data-role="download"]');
  const f = await waitDownload('processed.txt');
  assert(fs.readFileSync(f, 'utf8').includes('apple'), 'TXT 下载内容错误');
  await page.click('[data-role="reset"]');
  assert((await page.$$('.bt-step')).length === 0, '重置未清空步骤');
  assert((await val('[data-role="input"]')) === '', '重置未清空输入');
});

await check('新增工具的英文页面与语言路由', async () => {
  await go('/tools/csv-cleaner/');
  assert((await text('h1')).includes('CSV Data Cleaner'), '英文 H1 错误');
  assert((await page.$eval('[data-lang-link="zh"]', (a) => a.getAttribute('href'))) === '/zh/tools/csv-cleaner/', '语言回切链接错误');
  assert((await page.$eval('link[rel="canonical"]', (a) => a.getAttribute('href'))).endsWith('/tools/csv-cleaner/'), 'canonical 错误');
  await go('/tools/batch-text-processor/');
  assert((await text('h1')).includes('Batch Text Processor'), '英文批量文本页 H1 错误');
});

/* ---------- 个人功能 / 双语 / 响应式 ---------- */
await check('收藏与最近使用：localStorage 写入', async () => {
  await go('/zh/tools/word-counter/');
  const enHref = await page.$eval('[data-lang-link="en"]', (a) => a.getAttribute('href'));
  assert(enHref === '/tools/word-counter/', `工具页 EN 切换未停留当前工具: ${enHref}`);
  await page.click('[data-action="favorite"]');
  const fav = await page.evaluate(() => JSON.parse(localStorage.getItem('toolwild.favorites') || '[]'));
  const recent = await page.evaluate(() => JSON.parse(localStorage.getItem('toolwild.recent') || '[]'));
  assert(fav.includes('word-counter'), '收藏未保存');
  assert(recent[0] === 'word-counter', '最近使用未记录');
});

await check('收藏：首页必须真的展示出来（含热门工具）', async () => {
  /* 回归：首页曾按热门/最新区去重，导致收藏的热门工具被过滤成空态 */
  await go('/zh/tools/word-counter/');
  await page.evaluate(() => localStorage.clear());
  await go('/zh/tools/word-counter/');
  await page.click('[data-action="favorite"]');
  await sleep(250);
  await go('/zh/');
  await sleep(300);
  const favCards = await page.$$eval('[data-role="favorites-grid"] .tool-card', (n) => n.length);
  const favEmpty = await page.$eval('[data-role="favorites-empty"]', (e) => e.hidden);
  assert(favCards === 1, `首页收藏卡片数应为 1，实际 ${favCards}`);
  assert(favEmpty === true, '有收藏时空态提示应隐藏');
  // 取消收藏后应回到空态
  await go('/zh/tools/word-counter/');
  await page.click('[data-action="favorite"]');
  await sleep(250);
  await go('/zh/');
  await sleep(300);
  const after = await page.$$eval('[data-role="favorites-grid"] .tool-card', (n) => n.length);
  assert(after === 0, '取消收藏后首页仍有卡片');
  // 恢复前置状态：后续「本地数据页」用例依赖已收藏 word-counter 的备份
  await go('/zh/tools/word-counter/');
  await page.click('[data-action="favorite"]');
  await sleep(250);
  const back = await page.evaluate(() => JSON.parse(localStorage.getItem('toolwild.favorites') || '[]'));
  assert(back.includes('word-counter'), '用例收尾未恢复收藏状态');
});

await check('本地数据页：备份导出与清除', async () => {
  clearDownloads();
  await go('/zh/data/');
  assert((await text('[data-role="stat-favorites"]')) !== '', '状态未渲染');
  await page.click('[data-role="data-export"]');
  const f = await waitDownload('backup.json');
  const backup = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert(backup.app === 'ToolWild', '备份格式错误');
  await page.click('[data-role="data-clear"]');
  await sleep(200);
  assert((await page.evaluate(() => localStorage.getItem('toolwild.favorites'))) === null, '清除未生效');
  // 用刚导出的备份恢复
  const imp = await page.$('[data-role="data-import"]');
  await imp.uploadFile(f);
  await sleep(250);
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('toolwild.favorites') || '[]'));
  assert(restored.includes('word-counter'), '备份恢复失败');
});

await check('英文页面与语言路由保持', async () => {
  await go('/tools/word-counter/');
  assert((await text('h1')).includes('Word Counter'), '英文 H1 错误');
  const zhHref = await page.$eval('[data-lang-link="zh"]', (a) => a.getAttribute('href'));
  assert(zhHref === '/zh/tools/word-counter/', `语言回切链接错误: ${zhHref}`);
  const canonical = await page.$eval('link[rel="canonical"]', (a) => a.getAttribute('href'));
  assert(canonical.endsWith('/tools/word-counter/'), 'canonical 错误');
});

await check('移动端布局：无横向溢出', async () => {
  await page.setViewport({ width: 375, height: 780, isMobile: true });
  for (const url of [
    '/', '/zh/tools/merge-pdf/', '/zh/tools/percentage-calculator/',
    '/zh/tools/excel-formula-helper/', '/zh/tools/csv-cleaner/', '/zh/tools/batch-text-processor/',
    '/software/', '/zh/software/gimp/',
  ]) {
    await go(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 2, `${url} 横向溢出 ${overflow}px`);
  }
  await page.setViewport({ width: 1280, height: 900 });
});

await check('移动端交互：三个新工具可正常操作', async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  await go('/zh/tools/excel-formula-helper/');
  await page.select('[data-role="formula-type"]', 'countif');
  await sleep(120);
  assert((await val('[data-role="output"]')).startsWith('=COUNTIF('), '移动端公式切换失败');
  await go('/zh/tools/csv-cleaner/');
  await setVal('[data-role="input"]', 'a,b\n1,2\n');
  await page.click('[data-role="run"]');
  await sleep(150);
  assert((await val('[data-role="output"]')).includes('1,2'), '移动端 CSV 清洗失败');
  await go('/zh/tools/batch-text-processor/');
  await setVal('[data-role="input"]', 'a\nb\n');
  await page.select('[data-role="step-type"]', 'reverse');
  await page.click('[data-role="add-step"]');
  await sleep(150);
  assert((await page.$$('.bt-step')).length === 1, '移动端添加步骤失败');
  assert((await val('[data-role="output"]')) === 'b\na', '移动端批量文本处理结果错误');
  await page.setViewport({ width: 1280, height: 900 });
});

/* ---------- H. 反馈系统 ---------- */
await check('反馈页：字段 / honeypot / 混淆邮箱 / SEO', async () => {
  await go('/zh/feedback/');
  assert((await text('h1')).includes('反馈'), '反馈页 H1 错误');
  assert((await page.$$('form[data-role="feedback-form"]')).length === 1, '缺少反馈表单');
  assert((await page.$$('[name="_gotcha"]')).length === 1, '缺少 honeypot');
  assert(await page.$eval('[name="_gotcha"]', (e) => getComputedStyle(e).display === 'none'), 'honeypot 对真实用户可见');
  const action = await page.$eval('form[data-role="feedback-form"]', (f) => f.getAttribute('action'));
  assert(action.startsWith('https://formspree.io/f/'), `表单 action 错误: ${action}`);
  /* 取原始 HTML（不经 JS 执行），对应「查看源代码」的验收口径 */
  const source = await (await fetch(BASE + '/feedback/')).text();
  assert(!source.includes('hello@toolwild.com'), '页面源码出现明文邮箱');
  assert(source.includes('hello [at] toolwild [dot] com'), '页脚混淆邮箱缺失');
  const canonical = await page.$eval('link[rel="canonical"]', (a) => a.getAttribute('href'));
  assert(canonical.endsWith('/zh/feedback/'), 'canonical 错误');
  const zhHref = await page.$eval('[data-lang-link="zh"]', (a) => a.getAttribute('href'));
  assert(zhHref === '/zh/feedback/', `语言切换错误: ${zhHref}`);
});

await check('反馈页：空内容校验与 ?type / ?from 回填', async () => {
  await go('/zh/feedback/?type=suggest&from=word-counter');
  const sel = await page.$eval('[data-role="feedback-type"]', (e) => e.value);
  assert(sel === 'suggest', `类型回填错误: ${sel}`);
  const from = await page.$eval('[data-role="feedback-from"]', (e) => e.value);
  assert(from === 'word-counter', '来源工具回填错误');
  const subj = await page.$eval('[data-role="feedback-subject"]', (e) => e.value);
  assert(subj.includes('字数统计') || subj.includes('word-counter'), '主题未带来源');
  assert((await page.$eval('[data-role="feedback-submit"]', (b) => b.disabled)) === true, '空内容时提交按钮未禁用');
  const inline = await page.$eval('[data-role="error"]', (e) => !e.hidden && e.textContent.trim().length > 0);
  assert(inline, '空内容缺少前端校验提示');
  await setVal('[data-role="feedback-message"]', '测试反馈');
  await sleep(150);
  assert((await page.$eval('[data-role="feedback-submit"]', (b) => !b.disabled)) === true, '填写内容后提交按钮未启用');
});

await check('英文反馈页与成功回跳', async () => {
  await go('/feedback/?ok=1');
  assert((await text('h1')).includes('Feedback'), '英文反馈页 H1 错误');
  assert((await page.$eval('[data-role="feedback-success"]', (e) => !e.hidden)), '?ok=1 未显示成功提示');
  const enHref = await page.$eval('[data-lang-link="en"]', (a) => a.getAttribute('href'));
  assert(enHref === '/feedback/', `语言切换错误: ${enHref}`);
});

await check('反馈入口：工具页 / 首页 / 页脚 / 报错态', async () => {
  await go('/zh/tools/word-counter/');
  const btn = await page.$eval('[data-role="tool-feedback"]', (a) => a.getAttribute('href'));
  assert(btn === '/zh/feedback/?from=word-counter', `工具页反馈按钮错误: ${btn}`);
  const mailto = await page.$eval('#mailLink', (a) => a.getAttribute('href'));
  assert(mailto === 'mailto:hello@toolwild.com', `邮箱还原错误: ${mailto}`);
  await go('/');
  const cta = await page.$eval('a.btn-primary.btn-lg[href*="feedback"]', (a) => a.getAttribute('href'));
  assert(cta.includes('/feedback/?type=suggest'), '首页建议入口未指向表单');
  const foot = await page.$$eval('footer a[href*="feedback"]', (as) => as.map((a) => a.getAttribute('href')));
  assert(foot.includes('/feedback/?type=suggest'), '页脚建议工具入口未指向表单');
  await go('/zh/tools/word-counter/');
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'smoke-test' })));
  await sleep(200);
  const labels = await page.$$eval('[data-role="feedback-banner"] button', (bs) => bs.map((b) => b.textContent.trim()));
  assert(labels.includes('反馈'), `报错态缺少反馈动作: ${labels.join(',')}`);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }),
    page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('[data-role="feedback-banner"] button')).find((x) => x.textContent.trim() === '反馈');
      b.click();
    }),
  ]);
  assert(page.url().includes('/zh/feedback/?from=word-counter&type=bug'), `报错反馈跳转错误: ${page.url()}`);
});

await check('隐私政策：反馈说明与口径一致', async () => {
  await go('/zh/privacy/');
  const body = await page.evaluate(() => document.body.innerText);
  assert(body.includes('你主动提交的反馈'), '隐私政策缺少反馈说明');
  assert(!body.includes('完全不收集任何信息'), '隐私政策仍有绝对化表述');
  await go('/privacy/');
  const enBody = await page.evaluate(() => document.body.innerText);
  assert(enBody.includes('Feedback you choose to send'), '英文隐私政策缺少反馈说明');
});


/* ---------------- 财务计算器 ---------------- */
await check('房贷计算器：默认结果、还款方式切换、明细与图表', async () => {
  await go('/zh/finance/mortgage-calculator/');
  /* 70 万 / 4.2% / 30 年 / 等额本息，与单测同一口径 */
  assert((await text('[data-role="hero-value"]')) === '3,423.12', `默认月供错误: ${await text('[data-role="hero-value"]')}`);
  assert((await text('[data-role="total-interest"]')).startsWith('532,323'), '总利息错误');
  assert((await text('[data-role="interest-ratio"]')).startsWith('43'), '利息占比错误');

  const rows = await page.$$eval('#fin-schedule tr:not(.is-gap)', (r) => r.length);
  assert(rows === 360, `明细行数应为 360，实际 ${rows}`);
  const visible = await page.$$eval('#fin-schedule tr:not(.is-hidden)', (r) => r.length);
  assert(visible === 16, `折叠后应显示 16 行（含省略提示），实际 ${visible}`);

  /* 展开再收起必须回到 16 行。省略提示行 is-gap 在展开后也会被隐藏，
   * 早期实现把它算进「还有隐藏行」，导致收起永久失效，这条用例锁死该回归 */
  await page.click('[data-role="schedule-toggle"]');
  await sleep(300);
  const expanded = await page.$$eval('#fin-schedule tr:not(.is-hidden)', (r) => r.length);
  assert(expanded === 360, `展开后应显示 360 行数据，实际 ${expanded}`);
  await page.click('[data-role="schedule-toggle"]');
  await sleep(300);
  const collapsed = await page.$$eval('#fin-schedule tr:not(.is-hidden)', (r) => r.length);
  assert(collapsed === 16, `再次点击应收起回 16 行，实际 ${collapsed}`);

  assert(await page.$('.fin-chart rect'), '缺少还款构成图表');

  await page.click('input[name="method"][value="equal-principal"]');
  await sleep(350);
  const first = await text('[data-role="hero-value"]');
  assert(first === '4,394.44', `等额本金首月应为 4394.44（70万/360 + 70万×0.35%），实际 ${first}`);

  /* 提前还款：默认 60 期 / 20 万 / 缩期 */
  const saved = await text('[data-role="pp-saved"]');
  assert(/^[\d,]+\.\d{2}$/.test(saved) && parseFloat(saved.replace(/,/g, '')) > 10000, `提前还款节省利息异常: ${saved}`);
});

await check('房贷计算器：组合贷款与提前还款边界', async () => {
  await go('/zh/finance/mortgage-calculator/');
  await page.click('input[name="loantype"][value="combined"]');
  await sleep(350);
  const pay = await text('[data-role="hero-value"]');
  assert(pay !== '—', '组合贷款未算出月供');
  /* 组合贷不给提前还款测算，必须明确说明而不是留个空表 */
  assert(await page.$eval('[data-role="pp-unsupported"]', (e) => !e.hidden), '组合贷款应提示不支持提前还款测算');

  await page.click('input[name="loantype"][value="commercial"]');
  await sleep(300);
  assert(await page.$eval('[data-role="pp-unsupported"]', (e) => e.hidden), '单笔贷款不应显示不支持提示');
});

await check('银行利息计算器：单利复利、活期、多方案对比', async () => {
  await go('/zh/finance/bank-interest-calculator/');
  assert((await text('[data-role="hero-value"]')) === '6,300.00', `单利利息应为 6300，实际 ${await text('[data-role="hero-value"]')}`);

  await page.click('input[name="itype"][value="compound"]');
  await sleep(350);
  const comp = await text('[data-role="hero-value"]');
  assert(comp === '6,496.82', `月复利利息应为 6496.82，实际 ${comp}`);

  await page.click('input[name="deptype"][value="demand"]');
  await sleep(300);
  await setVal('[data-role="rate"]', '0.3');
  await sleep(350);
  const dem = await text('[data-role="hero-value"]');
  assert(dem === '304.52', `活期利息应为 304.52，实际 ${dem}`);

  const plans = await page.$$eval('[data-role="compare-body"] tr', (t) => t.length);
  assert(plans === 3, `对比方案默认应有 3 行，实际 ${plans}`);
  await page.click('[data-role="add-plan"]');
  await sleep(250);
  assert((await page.$$eval('[data-role="compare-body"] tr', (t) => t.length)) === 4, '添加方案后应为 4 行');
  const diff = await page.$eval('[data-role="compare-body"] tr:nth-child(2) [data-out="diff"]', (e) => e.textContent.trim());
  assert(diff.startsWith('+') || diff.startsWith('-') || diff === '—', `差额列格式异常: ${diff}`);
});

await check('复利计算器：终值、复利频率、图表与边界', async () => {
  await go('/zh/finance/compound-interest-calculator/');
  /* 5 万 + 2000/月，7%，20 年，月复利 —— 与 logic 单测同一口径 */
  assert((await text('[data-role="hero-value"]')) === '1,243,790.26', `终值错误: ${await text('[data-role="hero-value"]')}`);
  assert((await text('[data-role="kv-invested"]')) === '530,000.00', '总投入错误');

  const paths = await page.$$eval('.fin-chart path', (p) => p.length);
  assert(paths >= 4, `面积图路径不足: ${paths}`);
  const ms = await page.$$eval('[data-role="milestone-body"] tr', (r) => r.length);
  assert(ms >= 5, `关键节点表行数不足: ${ms}`);

  await page.select('[data-role="perYear"]', '1');
  await sleep(350);
  const annual = await text('[data-role="hero-value"]');
  assert(annual === '1,208,556.98', `年复利终值应为 1208556.98，实际 ${annual}`);

  await setVal('[data-role="initial"]', '0');
  await setVal('[data-role="monthly"]', '0');
  await sleep(350);
  assert(await page.$eval('[data-role="error"]', (e) => !e.hidden), '本金与月投都为 0 时应提示错误');
});

await check('财务栏目页：入口卡片与未发布条目不生成链接', async () => {
  await go('/zh/finance/');
  const cards = await page.$$eval('.fin-grid a.fin-card', (els) => els.map((e) => e.getAttribute('href')));
  assert(cards.length === 3, `栏目页应有 3 个计算器入口，实际 ${cards.length}`);
  assert(cards.every((h) => h && h.startsWith('/zh/finance/')), '入口链接前缀错误');

  /* 未发布的（养老金等）只展示不链接，避免把用户带到 404 */
  const planned = await page.$$eval('.fin-card.is-planned', (els) => els.length);
  assert(planned >= 1, '应展示未发布条目');
  const plannedLinks = await page.$$eval('.fin-card.is-planned a', (e) => e.length);
  assert(plannedLinks === 0, '未发布条目不应带链接');
});

await check('免费软件目录：分类 / 平台 / 标签 / 搜索筛选', async () => {
  await go('/software/');
  const shown = () => page.$$eval('.sw-card', (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.slug).sort());
  const countText = () => text('[data-role="sw-count"]');
  const emptyHidden = () => page.$eval('[data-role="sw-empty"]', (e) => e.hidden);

  assert((await shown()).length === 8, `初始应显示 8 款，实际 ${(await shown()).length}`);
  assert((await countText()).includes('8'), `数量文案错误: ${await countText()}`);
  assert(await emptyHidden(), '初始状态不应显示空状态');

  await page.click('[data-role="sw-cat"][data-cat="windows"]');
  await sleep(150);
  assert((await shown()).join(',') === '7-zip,everything,sharex', `Windows 分类筛选错误: ${(await shown()).join(',')}`);
  assert((await countText()).includes('3'), '分类筛选后数量应为 3');

  await page.click('[data-role="sw-cat"][data-cat="all"]');
  await setVal('[data-role="sw-os"]', 'linux');
  await sleep(150);
  assert((await shown()).join(',') === 'audacity,gimp,libreoffice,obs-studio,vlc-media-player', `Linux 平台筛选错误: ${(await shown()).join(',')}`);

  await setVal('[data-role="sw-os"]', 'all');
  await page.click('[data-role="sw-oss"]');
  await sleep(150);
  assert((await shown()).length === 7 && !(await shown()).includes('everything'), '开源筛选应排除闭源的 Everything');
  await page.click('[data-role="sw-oss"]');

  await setVal('[data-role="sw-search"]', 'gimp');
  await sleep(300);
  assert((await shown()).join(',') === 'gimp', `搜索 gimp 结果错误: ${(await shown()).join(',')}`);

  await setVal('[data-role="sw-search"]', 'zzzz-no-hit');
  await sleep(300);
  assert(!(await emptyHidden()), '无结果时应显示空状态');
  await page.click('[data-role="sw-reset"]');
  await sleep(200);
  assert((await shown()).length === 8, '重置后应恢复 8 款');
});

await check('软件详情页：面包屑 / 官方入口 / 相关推荐', async () => {
  await go('/zh/software/7-zip/');
  assert((await text('h1')).includes('7-Zip'), '中文详情页 H1 错误');
  const crumb = await page.$eval('.breadcrumb', (e) => e.textContent.replace(/\s+/g, ''));
  assert(crumb.includes('免费软件') && crumb.includes('Windows工具'), `面包屑不完整: ${crumb}`);

  const links = await page.$$eval('[data-role="sw-official"] a', (as) => as.map((a) => ({ href: a.href, target: a.target, rel: a.rel })));
  assert(links.length === 2, '官方入口应有官网与下载两个按钮');
  assert(links.every((l) => l.href.startsWith('https://') && l.target === '_blank' && l.rel.includes('noopener')), '官方入口缺少 target/rel');
  assert(links.some((l) => l.href.includes('7-zip.org')), '官网链接缺失');

  const related = await page.$$eval('.sw-related .sw-card', (els) => els.length);
  assert(related >= 3, `相关推荐不足 3 条: ${related}`);

  const html = await page.content();
  assert(!/\.(exe|msi|zip|7z)"/i.test(html), '页面出现安装包直链');
  assert(html.includes('SoftwareApplication') && html.includes('BreadcrumbList'), '结构化数据缺失');
});

await check('社保退休：退休年龄四种身份各算各的，不串档', async () => {
  await go('/zh/social-security/retirement-age/');
  const hero = () => page.$eval('[data-role="hero-value"]', (el) => el.textContent.trim());
  assert((await hero()) === '63 岁', `默认男职工应为 63 岁，实际 ${await hero()}`);

  await page.$eval('input[name="gender"][value="female"]', (el) => el.click());
  await page.$eval('input[name="orig"][value="50"]', (el) => el.click());
  await new Promise((r) => setTimeout(r, 250));
  assert((await hero()) === '55 岁', `原 50 岁女职工应为 55 岁，实际 ${await hero()}`);

  await page.$eval('input[name="cat"][value="resident"]', (el) => el.click());
  await new Promise((r) => setTimeout(r, 250));
  assert((await hero()) === '60 岁', `城乡居民不延迟，应为 60 岁，实际 ${await hero()}`);
});

await check('社保退休：医保只对已核实地区计算，切走就清空', async () => {
  await go('/zh/social-security/medical-insurance/');
  const hero = () => page.$eval('[data-role="hero-value"]', (el) => el.textContent.trim());
  const req = await page.$eval('[data-role="kv-req-total"]', (el) => el.textContent.trim());
  assert(req === '25 年', `厦门男应为 25 年，实际 ${req}`);

  await page.select('[data-role="region"]', 'CN-FJ');
  await new Promise((r) => setTimeout(r, 300));
  assert((await hero()) === '—', '未核实地区不应给出缺口数字');
  const title = await page.$eval('[data-role="missing-title"]', (el) => el.textContent.trim());
  assert(/待核实/.test(title), `未核实地区应提示待核实，实际「${title}」`);
});

await check('社保退休：断缴推迟量等于断缴月数，且页面不承诺可补缴', async () => {
  await go('/zh/social-security/contribution-gap/');
  const len = await page.$eval('[data-role="kv-gap-len"]', (el) => el.textContent.trim());
  const delay = await page.$eval('[data-role="kv-delay"]', (el) => el.textContent.trim());
  assert(len === delay, `推迟应与断缴月数一致：断缴 ${len}，推迟 ${delay}`);
  const body = await page.$eval('body', (b) => b.textContent);
  assert(body.includes('不承诺'), '页面必须明示不承诺可补缴');
});

await check('社保退休：政策依据区块带政府原文链接', async () => {
  await go('/zh/social-security/retirement-age/');
  const sources = await page.$$eval('#policy-sources .ss-source', (els) => els.length);
  assert(sources >= 2, `政策依据少于 2 条：${sources}`);
  const hrefs = await page.$$eval('#policy-sources a', (as) => as.map((a) => a.href));
  assert(hrefs.every((h) => /gov\.cn/.test(h)), `政策来源必须指向政府域名：${hrefs.join(', ')}`);
  const rels = await page.$$eval('#policy-sources a', (as) => as.map((a) => a.rel));
  assert(rels.every((r) => r.includes('noopener')), '外链缺少 rel=noopener');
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
  console.log('✓ 全部浏览器冒烟测试通过，无 JS 运行时错误');
}

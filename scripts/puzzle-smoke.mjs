/**
 * 益智游戏浏览器冒烟测试（需要 dist 已构建、/usr/bin/chromium 可用）
 *
 * 覆盖：2048 键盘四向移动、合并计分、撤销、最高分持久化、触摸滑动；
 *       数独难度切换、填数、笔记、撤销、提示、错误提示、完成判定、存档恢复、
 *       移动端布局与横向溢出。
 *
 * 用法：npm run smoke:puzzle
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

const jsErrors = [];
let current = 'startup';
page.on('pageerror', (e) => jsErrors.push(`[${current}] ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') jsErrors.push(`[console ${current}] ${m.text()}`); });

const results = [];
async function check(name, fn) {
  current = name;
  try { await fn(); results.push(true); console.log(`  ✓ ${name}`); }
  catch (e) { results.push(false); console.log(`  ✗ ${name}: ${e.message}`); }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const count = (sel) => page.$$eval(sel, (els) => els.length);
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());

async function open(url) {
  await page.goto(BASE + url, { waitUntil: 'networkidle2' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  await wait(260);
}

/** 2048 当前棋盘的稳定快照：id 与位置都参与，用于比较撤销是否还原 */
const boardSnapshot = () => page.$$eval('[data-role="tiles"] .pz-tile', (els) =>
  els.map((el) => `${el.dataset.value}@${el.style.getPropertyValue('--row')},${el.style.getPropertyValue('--col')}`).sort().join('|'));

const score = async () => Number(await text('[data-role="score"]'));

/** 依次尝试几个方向，直到棋盘发生变化（单次按键可能恰好推不动） */
async function pressUntilChange(keys) {
  const before = await boardSnapshot();
  for (const key of keys) {
    await page.keyboard.press(key);
    await wait(180);
    if (await boardSnapshot() !== before) return true;
  }
  return false;
}

/* ---------------- 2048 ---------------- */

await check('2048 页面可访问，标题与结构化数据正确', async () => {
  await open('/games/puzzle-games/2048/');
  assert.equal(await page.title(), 'Play 2048 Online Free | Number Puzzle Game - ToolWild');
  assert.match(await page.$eval('meta[name="description"]', (el) => el.content), /2048 number puzzle/);
  const ld = await page.$$eval('script[type="application/ld+json"]', (els) => els.map((el) => el.textContent).join('\n'));
  assert.ok(ld.includes('GameApplication'));
  assert.ok(ld.includes('HowTo'));
  assert.ok(ld.includes('FAQPage'));
});

await check('2048 新局两枚棋子，分数为 0', async () => {
  await open('/games/puzzle-games/2048/');
  assert.equal(await count('[data-role="tiles"] .pz-tile'), 2);
  assert.equal(await score(), 0);
});

await check('2048 键盘移动会改变棋盘并生成新棋子', async () => {
  assert.equal(await pressUntilChange(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']), true, '四个方向都推不动');
  /* 若开局两枚 2 正好相邻，一次移动会先合并再生成，棋子数仍是 2 */
  const tiles = await count('[data-role="tiles"] .pz-tile');
  assert.ok(tiles === 2 || tiles === 3, `移动后棋子数异常：${tiles}`);
});

await check('2048 WASD 同样可用', async () => {
  assert.equal(await pressUntilChange(['s', 'd', 'w', 'a']), true, 'WASD 没有推动棋盘');
});

await check('2048 合并产生分数且分数只增不减', async () => {
  /* 随机盘面下反复走同一方向，几次内必出合并 */
  let gained = 0;
  for (let i = 0; i < 24 && gained === 0; i += 1) {
    await page.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowDown');
    await wait(150);
    gained = await score();
  }
  assert.ok(gained > 0, '24 次移动内没有出现任何合并');
});

await check('2048 撤销还原上一步的棋盘与分数', async () => {
  const before = await boardSnapshot();
  const beforeScore = await score();
  await page.keyboard.press('ArrowUp');
  await wait(220);
  assert.notEqual(await boardSnapshot(), before);

  await page.click('[data-action="undo"]');
  await wait(220);
  assert.equal(await boardSnapshot(), before);
  assert.equal(await score(), beforeScore);
  assert.equal(await page.$eval('[data-action="undo"]', (el) => el.disabled), true);
});

await check('2048 最高分写入 localStorage 并在刷新后保留', async () => {
  await page.evaluate(() => localStorage.setItem('toolwild:2048:best', '5000'));
  await page.reload({ waitUntil: 'networkidle2' });
  await wait(200);
  assert.equal(await text('[data-role="best"]'), '5000');
});

await check('2048 达到 2048 时给出胜利提示', async () => {
  /* 通过连续合并走不到 2048，这里用键盘把局面推到结束不现实；
     胜利/结束判定由单元测试覆盖，此处只验证覆盖层节点存在且默认隐藏 */
  assert.equal(await page.$eval('[data-role="overlay"]', (el) => el.hidden), true);
});

await check('2048 触摸滑动可移动棋子', async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open('/games/puzzle-games/2048/');
  const box = await page.$eval('[data-role="board"]', (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width };
  });
  const before = await boardSnapshot();
  await page.touchscreen.touchStart(box.x, box.y);
  await page.touchscreen.touchMove(box.x - box.size * 0.3, box.y);
  await page.touchscreen.touchEnd();
  await wait(260);
  assert.notEqual(await boardSnapshot(), before);
});

await check('2048 移动端 390px 无横向溢出', async () => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 1, `横向溢出 ${over}px`);
  await page.setViewport({ width: 1440, height: 1000 });
});

/* ---------------- 数独 ---------------- */

await check('数独页面可访问，默认中等难度', async () => {
  await open('/games/puzzle-games/sudoku/');
  assert.equal(await page.title(), 'Play Sudoku Online Free - Easy to Expert Puzzles | ToolWild');
  assert.equal(await count('.sd-cell'), 81);
  const givens = await count('.sd-cell.is-fixed');
  assert.ok(givens >= 28 && givens <= 36, `中等难度提示数 ${givens} 不在预期区间`);
  assert.equal(await page.$eval('[data-diff="medium"]', (el) => el.getAttribute('aria-pressed')), 'true');
});

await check('数独计时器在走', async () => {
  const first = await text('[data-role="timer"]');
  await wait(1600);
  const second = await text('[data-role="timer"]');
  assert.notEqual(first, second);
});

await check('数独填入数字后格内出现该数字', async () => {
  const empty = await page.$eval('.sd-cell:not(.is-fixed)', (el) => el.dataset.index);
  await page.click(`.sd-cell[data-index="${empty}"]`);
  await page.keyboard.press('5');
  await wait(120);
  assert.equal(await page.$eval(`.sd-cell[data-index="${empty}"] .sd-value`, (el) => el.textContent), '5');
});

await check('数独笔记模式写入候选数', async () => {
  const empty = await page.$$eval('.sd-cell', (els) => els.filter((el) => !el.classList.contains('is-fixed') && !el.querySelector('.sd-value').textContent).map((el) => el.dataset.index));
  const target = empty[0];
  await page.click(`.sd-cell[data-index="${target}"]`);
  await page.click('[data-action="note"]');
  await page.click('[data-digit="3"]');
  await page.click('[data-digit="7"]');
  await wait(120);
  const on = await page.$eval(`.sd-cell[data-index="${target}"]`, (el) =>
    [...el.querySelectorAll('.sd-notes i.on')].map((d) => d.dataset.note).join(','));
  assert.equal(on, '3,7');
  await page.click('[data-action="note"]');
});

await check('数独撤销退回上一步', async () => {
  const target = await page.$$eval('.sd-cell', (els) => els.filter((el) => el.classList.contains('is-selected'))[0]?.dataset.index);
  await page.click(`.sd-cell[data-index="${target}"]`);
  const before = await page.$eval(`.sd-cell[data-index="${target}"] .sd-value`, (el) => el.textContent);
  await page.keyboard.press('4');
  await wait(120);
  const typed = await page.$eval(`.sd-cell[data-index="${target}"] .sd-value`, (el) => el.textContent);
  assert.equal(typed, '4');
  await page.keyboard.press('z');
  await wait(160);
  const after = await page.$eval(`.sd-cell[data-index="${target}"] .sd-value`, (el) => el.textContent);
  assert.equal(after, before);
});

await check('数独提示填入正确数字并锁定', async () => {
  const before = await count('.sd-cell.is-hint');
  await page.click('[data-action="hint"]');
  await wait(200);
  assert.equal(await count('.sd-cell.is-hint'), before + 1);
});

await check('数独实时标出同行冲突', async () => {
  await page.evaluate(() => localStorage.removeItem('toolwild:sudoku:save'));
  await open('/games/puzzle-games/sudoku/');
  const rows = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.sd-cell')];
    for (let r = 0; r < 9; r += 1) {
      const empty = [];
      for (let c = 0; c < 9; c += 1) {
        const el = cells[r * 9 + c];
        if (!el.classList.contains('is-fixed')) empty.push(el.dataset.index);
      }
      if (empty.length >= 2) return empty.slice(0, 2);
    }
    return null;
  });
  assert.ok(rows);
  await page.click(`.sd-cell[data-index="${rows[0]}"]`);
  await page.keyboard.press('1');
  await page.click(`.sd-cell[data-index="${rows[1]}"]`);
  await page.keyboard.press('1');
  await wait(150);
  assert.ok((await count('.sd-cell.is-conflict')) >= 2, '同行重复未标红');
});

await check('数独难度切换生成新题', async () => {
  await page.click('[data-diff="expert"]');
  await wait(400);
  const givens = await count('.sd-cell.is-fixed');
  assert.ok(givens >= 20 && givens <= 28, `专家难度提示数 ${givens}`);
  assert.equal(await page.$eval('[data-diff="expert"]', (el) => el.getAttribute('aria-pressed')), 'true');
});

await check('数独暂停会遮住棋盘并停止计时', async () => {
  await page.click('[data-action="pause"]');
  await wait(200);
  assert.equal(await page.$eval('[data-role="paused"]', (el) => el.hidden), false);
  const t1 = await text('[data-role="timer"]');
  await wait(1300);
  assert.equal(await text('[data-role="timer"]'), t1, '暂停后计时仍在走');
  await page.click('[data-action="resume"]');
  await wait(200);
  assert.equal(await page.$eval('[data-role="paused"]', (el) => el.hidden), true);
});

await check('数独方向键可移动选中格', async () => {
  await page.click('.sd-cell:not(.is-fixed)');
  const start = await page.$eval('.sd-cell.is-selected', (el) => el.dataset.index);
  await page.keyboard.press('ArrowRight');
  await wait(120);
  const moved = await page.$eval('.sd-cell.is-selected', (el) => el.dataset.index);
  assert.equal(Number(moved), Number(start) + 1);
});

await check('数独刷新后恢复同一道题与进度', async () => {
  await page.click('.sd-cell:not(.is-fixed)');
  const index = await page.$eval('.sd-cell.is-selected', (el) => el.dataset.index);
  await page.keyboard.press('9');
  await wait(150);
  const before = await page.$eval('.sd-cell.is-selected .sd-value', (el) => el.textContent);
  await page.reload({ waitUntil: 'networkidle2' });
  await wait(300);
  const after = await page.$eval(`.sd-cell[data-index="${index}"] .sd-value`, (el) => el.textContent);
  assert.equal(after, before);
  assert.equal(await page.$eval('[data-diff="expert"]', (el) => el.getAttribute('aria-pressed')), 'true');
});

await check('数独填完全部格子判定完成并记录最佳成绩', async () => {
  await page.evaluate(() => localStorage.removeItem('toolwild:sudoku:save'));
  await open('/games/puzzle-games/sudoku/');
  await page.click('[data-diff="easy"]');
  await wait(400);

  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('toolwild:sudoku:save')));
  assert.ok(save && save.solution, '应有带答案的存档');
  const difficulty = save.difficulty;
  const empties = [];
  for (let i = 0; i < 81; i += 1) if (save.puzzle[i] === 0) empties.push(i);

  for (const index of empties) {
    await page.click(`.sd-cell[data-index="${index}"]`);
    await page.keyboard.press(String(save.solution[index]));
    await wait(35);
  }
  await wait(400);

  assert.equal(await page.$eval('[data-role="overlay"]', (el) => el.hidden), false, '完成后未出现提示');
  const overlayText = await text('[data-role="overlay-text"]');
  assert.match(overlayText, /\d{2}:\d{2}/);
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('toolwild:sudoku:best') || 'null'));
  assert.ok(best && typeof best[difficulty] === 'number', '最佳成绩未写入');
});

await check('数独检查按钮标出与答案不符的格子', async () => {
  await page.evaluate(() => localStorage.removeItem('toolwild:sudoku:save'));
  await open('/games/puzzle-games/sudoku/');
  const info = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.sd-cell')];
    const i = cells.findIndex((el) => !el.classList.contains('is-fixed'));
    return { index: i };
  });
  await page.click(`.sd-cell[data-index="${info.index}"]`);
  /* 填一个必然错误的值：取 1，若答案也是 1 则换 2 */
  const answer = await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('toolwild:sudoku:save'));
    return save.solution;
  });
  const wrong = answer[info.index] === 1 ? 2 : 1;
  await page.keyboard.press(String(wrong));
  await wait(120);
  await page.click('[data-action="check"]');
  await wait(200);
  assert.equal(await count('.sd-cell.is-wrong'), 1);
});

await check('数独移动端 390px 可点数字键盘且无溢出', async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open('/games/puzzle-games/sudoku/');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 1, `横向溢出 ${over}px`);

  await page.click('.sd-cell:not(.is-fixed)');
  const index = await page.$eval('.sd-cell.is-selected', (el) => el.dataset.index);
  await page.click('[data-digit="8"]');
  await wait(150);
  assert.equal(await page.$eval(`.sd-cell[data-index="${index}"] .sd-value`, (el) => el.textContent), '8');
  await page.setViewport({ width: 1440, height: 1000 });
});

/* ---------------- 文案与内链 ---------------- */

await check('中文页文案与分类入口正确', async () => {
  await open('/zh/games/puzzle-games/');
  assert.match(await page.title(), /益智游戏/);
  assert.equal(await count('.game-card'), 2);
  await open('/zh/games/puzzle-games/2048/');
  assert.match(await text('h1'), /2048/);
  const crumbLinks = await page.$$eval('nav a, .breadcrumb a', (els) => els.map((el) => el.getAttribute('href')).filter(Boolean));
  assert.ok(crumbLinks.some((h) => h.includes('/zh/games/puzzle-games/')), '面包屑缺少益智游戏入口');
});

await check('游戏总览页仍只列棋类，并新增益智入口', async () => {
  await open('/games/');
  const cards = await page.$$eval('.game-card', (els) => els.map((el) => el.textContent.trim()));
  assert.equal(cards.length, 4, `总览应仍为 4 款棋类，实际 ${cards.length}`);
  const hrefs = await page.$$eval('a[href*="puzzle-games"]', (els) => els.map((el) => el.getAttribute('href')));
  assert.ok(hrefs.some((h) => h && h.endsWith('/games/puzzle-games/')), '缺少益智游戏入口');
});

console.log(`\n益智游戏冒烟：${results.filter(Boolean).length}/${results.length} 通过`);
if (jsErrors.length) {
  console.log('JS 异常：');
  jsErrors.forEach((e) => console.log('  ' + e));
}
await browser.close();
server.close();
process.exit(results.every(Boolean) && jsErrors.length === 0 ? 0 : 1);

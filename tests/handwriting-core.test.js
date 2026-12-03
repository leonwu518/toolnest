import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAYOUT, PER_PAGE, TRACE_MODES, COMPOSE_MODES,
  toChars, compose, isTraced, paginate, summary,
} from '../src/scripts/tools/handwriting-core.js';
import { PRESETS } from '../src/data/handwriting/presets.js';

test('固定版式常量：A4 左右16/上下14边距 16mm格+2mm距 10列×15行', () => {
  assert.equal(LAYOUT.paperW, 210);
  assert.equal(LAYOUT.paperH, 297);
  assert.equal(LAYOUT.marginX, 16);
  assert.equal(LAYOUT.marginY, 14);
  assert.equal(LAYOUT.cellMm, 16);
  assert.equal(LAYOUT.gapMm, 2);
  assert.equal(LAYOUT.perRow, 10);
  assert.equal(LAYOUT.rowsPerPage, 15);
  assert.equal(PER_PAGE, 150);
});

test('可用宽度恰好容纳 10 列格 + 9 个间距：178mm', () => {
  const innerW = LAYOUT.paperW - 2 * LAYOUT.marginX;
  assert.equal(innerW, 178);
  assert.equal(LAYOUT.perRow * LAYOUT.cellMm + (LAYOUT.perRow - 1) * LAYOUT.gapMm, 178);
});

test('可用高度能容纳 15 行格 + 14 个间距：268mm ≤ 269mm', () => {
  const innerH = LAYOUT.paperH - 2 * LAYOUT.marginY;
  const usedH = LAYOUT.rowsPerPage * LAYOUT.cellMm + (LAYOUT.rowsPerPage - 1) * LAYOUT.gapMm;
  assert.equal(innerH, 269);
  assert.equal(usedH, 268);
  assert.ok(usedH <= innerH);
});

test('toChars 去除所有空白字符', () => {
  assert.deepEqual(toChars('天 地\n玄\t黄'), ['天', '地', '玄', '黄']);
});

test('toChars 空白模式返回空数组', () => {
  assert.deepEqual(toChars('天地', 'blank'), []);
});

test('toChars 姓名模式最多 12 字', () => {
  assert.equal(toChars('一二三四五六七八九十甲乙丙丁戊', 'name').length, 12);
});

test('toChars 默认上限 240 字', () => {
  assert.equal(toChars('字'.repeat(300), 'free').length, 240);
});

test('compose 逐字练习：只保留汉字，每字一次', () => {
  assert.deepEqual(compose(['天', '地'], 'char'), ['天', '地']);
});

test('compose 逐字练习：过滤标点符号', () => {
  assert.deepEqual(compose(['天', '，', '地', '。'], 'char'), ['天', '地']);
});

test('compose 原文连续：保留全部字符（含标点）', () => {
  assert.deepEqual(compose(['天', '，', '地'], 'passage'), ['天', '，', '地']);
});

test('isTraced demo：全部深色（不描红）', () => {
  const seq = ['天', '天', '地'];
  assert.equal(isTraced(seq, 0, 'demo'), false);
  assert.equal(isTraced(seq, 1, 'demo'), false);
});

test('isTraced trace：全部浅灰（描红）', () => {
  const seq = ['天', '地'];
  assert.equal(isTraced(seq, 0, 'trace'), true);
  assert.equal(isTraced(seq, 1, 'trace'), true);
});

test('isTraced blank：首字示范，重复字描红', () => {
  const seq = ['天', '天', '天', '地', '地'];
  assert.equal(isTraced(seq, 0, 'blank'), false); // 天 首次 → 深色
  assert.equal(isTraced(seq, 1, 'blank'), true);  // 天 重复 → 浅灰
  assert.equal(isTraced(seq, 2, 'blank'), true);
  assert.equal(isTraced(seq, 3, 'blank'), false); // 地 首次 → 深色
  assert.equal(isTraced(seq, 4, 'blank'), true);
});

test('paginate 空序列返回空', () => {
  assert.deepEqual(paginate([]), []);
});

test('paginate 恰好 150 字为一页', () => {
  const pages = paginate(Array.from({ length: PER_PAGE }, (_, i) => String(i)));
  assert.equal(pages.length, 1);
  assert.equal(pages[0].length, 150);
});

test('paginate 151 字分两页', () => {
  const pages = paginate(Array.from({ length: 151 }, () => '字'));
  assert.equal(pages.length, 2);
  assert.equal(pages[0].length, 150);
  assert.equal(pages[1].length, 1);
});

test('paginate 空白模式填满两页', () => {
  const pages = paginate([], 'blank');
  assert.equal(pages.length, 2);
  assert.equal(pages[0].length, 150);
  assert.equal(pages[0].every((c) => c === ''), true);
});

test('summary 返回规格摘要', () => {
  assert.deepEqual(summary(3), { pageCount: 3, gridMm: 16, rowsPerPage: 15, perRow: 10 });
});

test('诗词预设 6 条且均为纯汉字', () => {
  assert.equal(PRESETS.length, 6);
  const ids = PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['jingyesi', 'minnong', 'yonge', 'chunxiao', 'dengque', 'grade1']);
  for (const p of PRESETS) {
    assert.ok(p.label && p.text, `${p.id} 应有 label 与 text`);
    assert.equal(/^[一-龥]+$/.test(p.text), true, `${p.id} 应为纯汉字`);
  }
});

test('一年级常用字 41 字，包含「天土地」且顺序正确', () => {
  const g = PRESETS.find((p) => p.id === 'grade1');
  const chars = Array.from(g.text);
  assert.equal(chars.length, 41);
  assert.equal(chars.slice(6, 10).join(''), '天土地日');
  assert.equal(chars[40], '右');
});

test('静夜思 20 字，分 10 列 2 行', () => {
  const jys = PRESETS.find((p) => p.id === 'jingyesi');
  assert.equal(Array.from(jys.text).length, 20);
  const pages = paginate(compose(toChars(jys.text), 'passage'), 'free');
  assert.equal(pages.length, 1);
  assert.equal(pages[0].length, 20);
});

test('TRACE_MODES / COMPOSE_MODES 常量正确', () => {
  assert.deepEqual(TRACE_MODES, ['demo', 'trace', 'blank']);
  assert.deepEqual(COMPOSE_MODES, ['char', 'passage']);
});

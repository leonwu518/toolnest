/* CBM 计算核心单元测试：验收用例 + 解析容错 + 批量合计
 * 口径：内部换算成米再相乘；单件不乘件数；总体积乘且只乘一次；ft³ 由总体积换算。 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseDimExpression, calculateVolume, roundDecimal, formatCbm, formatCft,
  parseBatchInput, sumBatch, splitDimensions, CFT_PER_CBM, UOM_TO_M, MAX_DIM, MAX_QTY,
} from '../src/lib/cbm.js';

const near = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} ≉ ${expected}`);

/* ---------- 验收用例 ---------- */
test('验收 1：37.5*25.5*20.3 cm 单件 = 0.019412 CBM', () => {
  const p = parseDimExpression('37.5*25.5*20.3');
  assert.equal(p.ok, true);
  assert.equal(p.hasQty, false);
  assert.equal(p.qty, 1);
  const v = calculateVolume({ dims: p.dims, qty: p.qty, uom: 'cm' });
  near(v.perCbm, 0.019411875);
  assert.equal(formatCbm(v.perCbm), '0.019412');
  assert.equal(formatCbm(v.totalCbm), '0.019412');
});

test('验收 2：37.5*25.5*20.3*12 总体积 = 0.2329425 → 显示 0.232943，ft³ 8.226', () => {
  const p = parseDimExpression('37.5*25.5*20.3*12');
  assert.equal(p.ok, true);
  assert.equal(p.hasQty, true);
  assert.equal(p.qty, 12);
  const v = calculateVolume({ dims: p.dims, qty: p.qty, uom: 'cm' });
  assert.equal(formatCbm(v.perCbm), '0.019412', '单件不能被件数污染');
  near(v.totalCbm, 0.2329425);
  assert.equal(formatCbm(v.totalCbm), '0.232943');
  /* 立方英尺必须由总体积换算，不是单件 */
  near(v.totalCft, 0.2329425 * CFT_PER_CBM, 1e-9);
  assert.equal(formatCft(v.totalCft), '8.226');
});

test('验收 3：100*100*100 cm × 10 件 = 10 CBM', () => {
  const p = parseDimExpression('100*100*100*10');
  const v = calculateVolume({ dims: p.dims, qty: p.qty, uom: 'cm' });
  assert.equal(formatCbm(v.perCbm), '1.000000');
  assert.equal(formatCbm(v.totalCbm), '10.000000');
  near(v.totalCbm, 10);
});

test('验收 4：500*300*200*20 mm = 0.600000 CBM', () => {
  const p = parseDimExpression('500*300*200*20');
  const v = calculateVolume({ dims: p.dims, qty: p.qty, uom: 'mm' });
  assert.equal(formatCbm(v.perCbm), '0.030000');
  assert.equal(formatCbm(v.totalCbm), '0.600000');
});

test('验收 5：1.2*0.8*0.6*5 m = 2.880000 CBM', () => {
  const p = parseDimExpression('1.2*0.8*0.6*5');
  const v = calculateVolume({ dims: p.dims, qty: p.qty, uom: 'm' });
  assert.equal(formatCbm(v.totalCbm), '2.880000');
  assert.equal(formatCft(v.totalCft), '101.706');
});

test('验收 6：中文乘号 × 与全角/大小写分隔符都能识别', () => {
  const expect = [37.5, 25.5, 20.3];
  for (const raw of ['37.5×25.5×20.3', '37.5x25.5x20.3', '37.5X25.5X20.3', '37.5 ＊ 25.5 ＊ 20.3', '37.5 × 25.5 × 20.3']) {
    const p = parseDimExpression(raw);
    assert.equal(p.ok, true, `${raw} 应能解析`);
    assert.deepEqual(p.dims, expect, `${raw} 三边解析错误`);
  }
});

/* ---------- 单位换算口径 ---------- */
test('单位换算：内部统一用米，三种单位同尺寸结果一致', () => {
  const cases = [
    ['cm', [100, 100, 100]],
    ['mm', [1000, 1000, 1000]],
    ['m', [1, 1, 1]],
    ['in', [39.37007874015748, 39.37007874015748, 39.37007874015748]],
  ];
  for (const [uom, dims] of cases) {
    const v = calculateVolume({ dims, qty: 1, uom });
    near(v.perCbm, 1, 1e-9);
  }
  assert.equal(UOM_TO_M.m, 1);
  assert.equal(UOM_TO_M.cm, 0.01);
  assert.equal(UOM_TO_M.mm, 0.001);
});

test('件数只乘一次：单件体积与总件数无关', () => {
  const dims = [37.5, 25.5, 20.3];
  const one = calculateVolume({ dims, qty: 1, uom: 'cm' });
  const many = calculateVolume({ dims, qty: 12, uom: 'cm' });
  assert.equal(formatCbm(one.perCbm), formatCbm(many.perCbm));
  near(many.totalCbm, one.totalCbm * 12);
});

test('未知单位回退到厘米，件数为 0 或负数时按 1 件', () => {
  near(calculateVolume({ dims: [100, 100, 100], uom: 'furlong' }).perCbm, 1);
  assert.equal(calculateVolume({ dims: [100, 100, 100], qty: 0 }).qty, 1);
  assert.equal(calculateVolume({ dims: [100, 100, 100], qty: -3 }).qty, 1);
});

/* ---------- 解析容错 ---------- */
test('解析：空输入、数字不足、数字过多、连续分隔符、非法字符分别给出错误码', () => {
  assert.equal(parseDimExpression('').code, 'empty');
  assert.equal(parseDimExpression('   ').code, 'empty');
  assert.equal(parseDimExpression(null).code, 'empty');
  assert.equal(parseDimExpression('37.5*25.5').code, 'tooFew');
  assert.equal(parseDimExpression('37.5').code, 'tooFew');
  assert.equal(parseDimExpression('1*2*3*4*5').code, 'tooMany');
  assert.equal(parseDimExpression('37.5**25.5*20.3').code, 'separator');
  assert.equal(parseDimExpression('37.5*25.5*').code, 'separator');
  assert.equal(parseDimExpression('abc*25.5*20.3').code, 'invalid');
  assert.equal(parseDimExpression('37.5cm*25.5*20.3').code, 'invalid');
  assert.equal(parseDimExpression('37,5*25,5*20,3').code, 'invalid');
});

test('解析：负数与 0 都被拒绝', () => {
  assert.equal(parseDimExpression('-37.5*25.5*20.3').code, 'negative');
  assert.equal(parseDimExpression('37.5*0*20.3').code, 'zero');
  assert.equal(parseDimExpression('37.5*25.5*20.3*0').code, 'zero');
});

test('解析：件数必须是正整数', () => {
  assert.equal(parseDimExpression('37.5*25.5*20.3*2.5').code, 'qtyNotInteger');
  assert.equal(parseDimExpression('37.5*25.5*20.3*0.5').code, 'qtyNotInteger');
  const ok = parseDimExpression('37.5*25.5*20.3*1');
  assert.equal(ok.ok, true);
  assert.equal(ok.qty, 1);
});

test('解析：超大数值给出范围错误，而不是算出 Infinity', () => {
  assert.equal(parseDimExpression(`${MAX_DIM + 1}*25.5*20.3`).code, 'dimTooLarge');
  assert.equal(parseDimExpression(`1*2*3*${MAX_QTY + 1}`).code, 'qtyTooLarge');
  assert.equal(parseDimExpression('1e999*2*3').code, 'invalid');
});

test('解析：允许小数与前导点，允许 + 前缀', () => {
  assert.deepEqual(parseDimExpression('.5*.5*.5').dims, [0.5, 0.5, 0.5]);
  assert.deepEqual(parseDimExpression('+1*2*3').dims, [1, 2, 3]);
  assert.deepEqual(parseDimExpression('0.5*0.5*0.5*2').dims, [0.5, 0.5, 0.5]);
});

test('splitDimensions 保留空串，用于识别连续分隔符', () => {
  assert.deepEqual(splitDimensions('37.5**20'), ['37.5', '', '20']);
  assert.deepEqual(splitDimensions('   '), []);
});

/* ---------- 舍入 ---------- */
test('舍入：半值向上取整，且不引入二进制误差', () => {
  assert.equal(roundDecimal(0.2329425, 6), 0.232943);
  assert.equal(roundDecimal(1.0000005, 6), 1.000001);
  assert.equal(roundDecimal(0.0000004, 6), 0);
  assert.equal(formatCbm(0.6), '0.600000');
  assert.equal(formatCbm(2.88), '2.880000');
  assert.equal(formatCft(8.226286, 3), '8.226');
  assert.equal(formatCbm(NaN), '—');
  assert.equal(formatCbm(Infinity), '—');
});

/* ---------- 批量 ---------- */
test('批量：每行一组，单件/总体积分行计算并正确合计', () => {
  const parsed = parseBatchInput('37.5*25.5*20.3*12\n40*30*25*8\n50*40*30*5', { uom: 'cm' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.rows[0].qty, 12);
  assert.equal(formatCbm(parsed.rows[0].totalCbm), '0.232943');
  const sum = sumBatch(parsed.rows);
  assert.equal(sum.kinds, 3);
  assert.equal(sum.qty, 25);
  near(sum.totalCbm, 0.2329425 + 0.24 + 0.3);
  assert.equal(formatCbm(sum.totalCbm), '0.772943');
  near(sum.totalCft, sum.totalCbm * CFT_PER_CBM);
});

test('批量：空行忽略，缺件数按 1 件，坏行给出行号与错误码', () => {
  const parsed = parseBatchInput('37.5*25.5*20.3\n\n40*30\n50*40*30*abc', { uom: 'cm' });
  assert.equal(parsed.ok, false);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].qty, 1);
  assert.deepEqual(parsed.errors.map((e) => [e.line, e.code]), [[3, 'tooFew'], [4, 'invalid']]);
});

test('批量：全空输入既没有行也没有错误，由界面提示', () => {
  const parsed = parseBatchInput('\n  \n', { uom: 'cm' });
  assert.equal(parsed.rows.length, 0);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.ok, false);
});

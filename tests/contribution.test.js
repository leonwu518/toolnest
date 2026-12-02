/**
 * 缴费年限 / 断缴 / 医保年限测试
 *
 * 手算基准（写在这里，改代码时先看这几行）：
 *   1985-06 男 → 63 岁 → 2048-06 退休 → 最低 20 年（240 个月）
 *   已缴 96 个月，缺口 144 个月，从 2030-01 起缴 → 2030-01 + 143 = 2041-12
 *   厦门男：累计 25 年（300 月）+ 本市实际 10 年（120 月），两项同时满足，缺口取大者
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  toYM, fromYM, ymToLabel, splitMonths, normalizeGaps, reachYM,
  analyzeContribution, monthsBetween, comparePlans, medicalGap, medicalReady,
} from '../src/scripts/logic/contribution.js';
import { legalRetireAge } from '../src/scripts/logic/retirement.js';

const D = (y, m) => toYM(y, m);

test('月序号与年月互转', () => {
  assert.equal(toYM(2030, 1), 2030 * 12);
  assert.deepEqual(fromYM(D(2041, 12)), { year: 2041, month: 12 });
  assert.equal(ymToLabel(D(2041, 12)), '2041 年 12 月');
  assert.equal(ymToLabel(D(2041, 12), 'en'), 'Dec 2041');
});

test('月数拆分：144 → 12 年 0 个月', () => {
  assert.deepEqual(splitMonths(144), { years: 12, months: 0, total: 144 });
  assert.deepEqual(splitMonths(28), { years: 2, months: 4, total: 28 });
  assert.deepEqual(splitMonths(0), { years: 0, months: 0, total: 0 });
  assert.deepEqual(splitMonths(-5), { years: 0, months: 0, total: 0 });
});

test('断缴区间反转报错', () => {
  const r = normalizeGaps([{ fromYM: D(2028, 1), toYM: D(2027, 1) }]);
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'gap-reversed');
});

test('重叠断缴区间合并，避免重复扣减', () => {
  const r = normalizeGaps([
    { fromYM: D(2026, 1), toYM: D(2026, 12) },
    { fromYM: D(2026, 6), toYM: D(2027, 6) },
  ]);
  assert.equal(r.gaps.length, 1);
  assert.deepEqual(r.gaps[0], { from: D(2026, 1), to: D(2027, 6) });
});

test('相邻断缴区间也合并（2026-01~06 与 2026-07~12 是一整段）', () => {
  const r = normalizeGaps([
    { fromYM: D(2026, 7), toYM: D(2026, 12) },
    { fromYM: D(2026, 1), toYM: D(2026, 6) },
  ]);
  assert.equal(r.gaps.length, 1);
});

test('reachYM：连续缴 12 个月，从 2030-01 起 → 2030-12', () => {
  assert.equal(reachYM({ fromYM: D(2030, 1), needMonths: 12 }), D(2030, 12));
});

test('reachYM：需要 0 个月 → 当月即达到', () => {
  assert.equal(reachYM({ fromYM: D(2030, 1), needMonths: 0 }), D(2030, 1));
});

test('reachYM：跳过断缴月份', () => {
  // 2030-01 起，中间 2030-06~2030-08 断缴，需 12 个月 → 实际推到 2031-03
  const r = reachYM({ fromYM: D(2030, 1), needMonths: 12, gaps: [{ from: D(2030, 6), to: D(2030, 8) }] });
  assert.equal(r, D(2031, 3));
});

test('主场景：1985-06 男，已缴 96 月，2030-01 起缴 → 2041-12 达标', () => {
  const retire = legalRetireAge({ birthYear: 1985, birthMonth: 6, category: 'male' });
  assert.equal(retire.ageMonths, 63 * 12);
  assert.equal(retire.retireYear, 2048);
  const a = analyzeContribution({
    actualMonths: 96, deemedMonths: 0,
    resumeYM: D(2030, 1), retireYM: D(retire.retireYear, retire.retireMonth),
  });
  assert.equal(a.minMonths, 240);
  assert.equal(a.gapMonths, 144);
  assert.equal(a.reachYM, D(2041, 12));
  assert.equal(a.reachBeforeRetire, true);
});

test('已达年限：超出部分如实显示', () => {
  const a = analyzeContribution({ actualMonths: 260, deemedMonths: 0, resumeYM: D(2027, 1), retireYM: D(2048, 6) });
  assert.equal(a.satisfied, true);
  assert.equal(a.surplusMonths, 20);
  assert.equal(a.reachYM, null);
});

test('退休前缴不满：如实给出「不够」，不硬算成够', () => {
  const a = analyzeContribution({ actualMonths: 12, deemedMonths: 0, resumeYM: D(2047, 1), retireYM: D(2048, 6) });
  assert.equal(a.satisfied, false);
  assert.equal(a.reachBeforeRetire, false);
  assert.ok(a.shortAtRetireMonths > 0);
});

test('视同缴费年限计入累计，但不与工作实际年限混同', () => {
  const withDeemed = analyzeContribution({ actualMonths: 180, deemedMonths: 60, resumeYM: D(2030, 1), retireYM: D(2048, 6) });
  assert.equal(withDeemed.total, 240);
  assert.equal(withDeemed.satisfied, true);
  assert.equal(withDeemed.actual, 180);
  assert.equal(withDeemed.deemed, 60);
});

test('monthsBetween 跳过断缴', () => {
  const n = monthsBetween(D(2030, 1), D(2030, 12), [{ from: D(2030, 6), to: D(2030, 7) }]);
  assert.equal(n, 10);
});

test('方案比较：越晚开始缴，达标日期越晚，差值单调', () => {
  const plans = comparePlans({
    actualMonths: 96, deemedMonths: 0, retireYM: D(2048, 6),
    planYMs: [D(2027, 1), D(2028, 1), D(2030, 1)],
  });
  assert.equal(plans.length, 3);
  assert.equal(plans[0].deltaMonths, 0);
  assert.ok(plans[1].reachYM > plans[0].reachYM);
  assert.ok(plans[2].reachYM > plans[1].reachYM);
  assert.equal(plans[1].deltaMonths, 12);
  assert.equal(plans[2].deltaMonths, 36);
});

/* ---------- 医保 ---------- */
test('厦门男：累计 180 月 / 本市 60 月 → 缺口 120 月，卡在累计年限', () => {
  const m = medicalGap({ region: 'CN-FJ-XM', gender: 'male', localActualMonths: 60, totalMonths: 180 });
  assert.equal(m.valid, true);
  assert.equal(m.requiredTotalMonths, 300);
  assert.equal(m.requiredLocalMonths, 120);
  assert.equal(m.gapTotal, 120);
  assert.equal(m.gapLocal, 60);
  assert.equal(m.gap, 120, '两项同时满足，缺口取大者而不是相加');
  assert.equal(m.blocker, 'total');
  assert.equal(m.shortfallHandling, 'lump_sum');
});

test('厦门女：累计 200 月 / 本市 120 月 → 缺口 40 月', () => {
  const m = medicalGap({ region: 'CN-FJ-XM', gender: 'female', localActualMonths: 120, totalMonths: 200 });
  assert.equal(m.requiredTotalMonths, 240);
  assert.equal(m.gap, 40);
  assert.equal(m.blocker, 'total');
});

test('厦门：本地年限不足而累计够，卡在本市实际缴费', () => {
  const m = medicalGap({ region: 'CN-FJ-XM', gender: 'male', localActualMonths: 36, totalMonths: 320 });
  assert.equal(m.gapTotal, 0);
  assert.equal(m.gapLocal, 84);
  assert.equal(m.gap, 84);
  assert.equal(m.blocker, 'local');
});

test('厦门男 25 年 / 女 20 年，不能合并成一个数', () => {
  const m = medicalGap({ region: 'CN-FJ-XM', gender: 'male', localActualMonths: 0, totalMonths: 0 });
  const f = medicalGap({ region: 'CN-FJ-XM', gender: 'female', localActualMonths: 0, totalMonths: 0 });
  assert.notEqual(m.requiredTotalMonths, f.requiredTotalMonths);
  assert.equal(m.requiredTotalMonths - f.requiredTotalMonths, 60);
});

test('未核实地区返回 policy-missing，不给数字', () => {
  for (const region of ['CN-FJ-FZ', 'CN-FJ-QZ', 'CN']) {
    const r = medicalGap({ region, gender: 'male', localActualMonths: 0, totalMonths: 0 });
    assert.equal(r.valid, false, region);
    assert.equal(r.reason, 'policy-missing');
  }
});

test('提前退休：递减公式未公开，标记 supported=false 但仍返回原始数据供页面解释', () => {
  const m = medicalGap({ region: 'CN-FJ-XM', gender: 'male', localActualMonths: 60, totalMonths: 180, earlyRetire: true });
  assert.equal(m.supported, false);
  assert.equal(m.requiredTotalYears, 25, '25 年这个基准仍要显示出来');
});

test('medicalReady 只对厦门为真', () => {
  assert.equal(medicalReady('CN-FJ-XM'), true);
  assert.equal(medicalReady('CN-FJ-FZ'), false);
  assert.equal(medicalReady('CN'), false);
});

test('医保结果带来源，页面能直接印出处', () => {
  const m = medicalGap({ region: 'CN-FJ-XM', gender: 'male', localActualMonths: 0, totalMonths: 0 });
  assert.ok(Array.isArray(m.sources) && m.sources.length >= 2);
  for (const s of m.sources) {
    assert.ok(s.official_source.url.startsWith('https://'));
    assert.ok(s.official_source.quoted.length > 10);
  }
});

test('非法输入不产生 NaN', () => {
  const a = analyzeContribution({ actualMonths: NaN, deemedMonths: undefined, resumeYM: D(2030, 1), retireYM: D(2048, 6) });
  assert.equal(a.actual, 0);
  assert.equal(a.deemed, 0);
  assert.ok(Number.isFinite(a.gapMonths));
});

/**
 * 退休年龄与最低缴费年限测试
 *
 * 期望值来源：
 *   1. 官方对照表（《国务院关于渐进式延迟法定退休年龄的办法》附件 1–3）逐行核对
 *   2. 附件 4《提高最低缴费年限情况表》与「10 年提高 5 年、每年 6 个月」的算术自洽
 *   3. 不变量：延迟月数单调不减、封顶后恒定、提前下限不低于原法定年龄
 *
 * 不用「差不多对」的方式断言——年龄精确到月，差 1 个月就是错的。
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  legalRetireAge, flexibleWindow, minYearsFor, minMonthsFor, minYearsTable,
  formatAge, formatYM, buildLadder, CATEGORIES,
} from '../src/scripts/logic/retirement.js';

const ageOf = (cat, y, m) => legalRetireAge({ birthYear: y, birthMonth: m, category: cat }).ageMonths;

/* ---------- 附件 1：男职工 ---------- */
test('男职工：1965 年 1–4 月出生，60 岁 1 个月', () => {
  for (const m of [1, 2, 3, 4]) assert.equal(ageOf('male', 1965, m), 60 * 12 + 1, `1965-${m}`);
});
test('男职工：1965 年 5 月起每 4 个月多延 1 个月', () => {
  assert.equal(ageOf('male', 1965, 5), 60 * 12 + 2);
  assert.equal(ageOf('male', 1965, 8), 60 * 12 + 2);
  assert.equal(ageOf('male', 1965, 9), 60 * 12 + 3);
});
test('男职工：1968 年 7 月出生，60 岁 11 个月', () => {
  assert.equal(ageOf('male', 1968, 7), 60 * 12 + 11);
});
test('男职工：1976 年 8 月是最后一档 62 岁 11 个月', () => {
  assert.equal(ageOf('male', 1976, 8), 62 * 12 + 11);
});
test('男职工：1976 年 9 月起封顶 63 岁', () => {
  assert.equal(ageOf('male', 1976, 9), 63 * 12);
  assert.equal(ageOf('male', 1977, 1), 63 * 12);
  assert.equal(ageOf('male', 2005, 12), 63 * 12);
});
test('男职工：1964 年出生不延迟，仍是 60 岁', () => {
  assert.equal(ageOf('male', 1964, 6), 60 * 12);
  assert.equal(ageOf('male', 1960, 1), 60 * 12);
});

/* ---------- 附件 2：原法定 55 周岁女职工 ---------- */
test('女职工（原 55）：1970 年 1–4 月出生，55 岁 1 个月', () => {
  for (const m of [1, 2, 3, 4]) assert.equal(ageOf('female55', 1970, m), 55 * 12 + 1, `1970-${m}`);
});
test('女职工（原 55）：1981 年 8 月是最后一档 57 岁 11 个月', () => {
  assert.equal(ageOf('female55', 1981, 8), 57 * 12 + 11);
});
test('女职工（原 55）：1981 年 9 月起封顶 58 岁', () => {
  assert.equal(ageOf('female55', 1981, 9), 58 * 12);
  assert.equal(ageOf('female55', 1995, 3), 58 * 12);
});
test('女职工（原 55）：1969 年出生不延迟，仍是 55 岁', () => {
  assert.equal(ageOf('female55', 1969, 12), 55 * 12);
});

/* ---------- 附件 3：原法定 50 周岁女职工 ---------- */
test('女职工（原 50）：1975 年 1–2 月出生，50 岁 1 个月', () => {
  assert.equal(ageOf('female50', 1975, 1), 50 * 12 + 1);
  assert.equal(ageOf('female50', 1975, 2), 50 * 12 + 1);
});
test('女职工（原 50）：1975 年 3–4 月出生，50 岁 2 个月', () => {
  assert.equal(ageOf('female50', 1975, 3), 50 * 12 + 2);
  assert.equal(ageOf('female50', 1975, 4), 50 * 12 + 2);
});
test('女职工（原 50）：1984 年 10 月是最后一档 54 岁 11 个月', () => {
  assert.equal(ageOf('female50', 1984, 10), 54 * 12 + 11);
});
test('女职工（原 50）：1984 年 11 月起封顶 55 岁', () => {
  assert.equal(ageOf('female50', 1984, 11), 55 * 12);
  assert.equal(ageOf('female50', 2000, 6), 55 * 12);
});
test('女职工（原 50）：1974 年出生不延迟，仍是 50 岁', () => {
  assert.equal(ageOf('female50', 1974, 12), 50 * 12);
});

/* ---------- 不变量 ---------- */
test('不变量：延迟月数随出生时间单调不减', () => {
  for (const cat of ['male', 'female55', 'female50']) {
    let prev = -1;
    for (let y = 1960; y <= 2000; y += 1) {
      for (let m = 1; m <= 12; m += 1) {
        const d = legalRetireAge({ birthYear: y, birthMonth: m, category: cat }).delayMonths;
        assert.ok(d >= prev, `${cat} ${y}-${m} 延迟 ${d} 小于前一月 ${prev}`);
        prev = d;
      }
    }
  }
});

test('不变量：封顶后所有人年龄相同', () => {
  for (const [cat, cap] of [['male', 63], ['female55', 58], ['female50', 55]]) {
    const tail = [legalRetireAge({ birthYear: 2010, birthMonth: 1, category: cat }),
      legalRetireAge({ birthYear: 2010, birthMonth: 12, category: cat })];
    tail.forEach((r) => assert.equal(r.ageMonths, cap * 12));
  }
});

/* ---------- 退休年月 ---------- */
test('退休年月 = 出生年月 + 年龄', () => {
  const r = legalRetireAge({ birthYear: 1975, birthMonth: 3, category: 'female50' });
  assert.equal(r.retireYear, 2025);
  assert.equal(r.retireMonth, 5); // 50 岁 2 个月 → 2025-05
  assert.equal(formatYM(r.retireYear, r.retireMonth), '2025 年 5 月');
});

test('跨年进位正确', () => {
  const r = legalRetireAge({ birthYear: 1970, birthMonth: 11, category: 'male' });
  // 60 岁 11 个月（1970-11 落在 1965-01 起第 71 个月 → 第 18 组）
  assert.equal(r.ageMonths, 60 * 12 + 18);
  assert.equal(r.retireYear, 2032);
  assert.equal(r.retireMonth, 5);
});

/* ---------- 城乡居民 ---------- */
test('城乡居民不参与延迟，男女都是 60 岁', () => {
  for (const y of [1960, 1975, 1990, 2005]) {
    const r = legalRetireAge({ birthYear: y, birthMonth: 6, category: 'resident' });
    assert.equal(r.ageMonths, 60 * 12);
    assert.equal(r.delayMonths, 0);
    assert.equal(r.noDelay, true);
  }
});

/* ---------- 弹性区间 ---------- */
test('弹性提前下限不低于原法定年龄（改革后 63 岁的人最多提前到 60）', () => {
  const r = legalRetireAge({ birthYear: 1990, birthMonth: 1, category: 'male' });
  const w = flexibleWindow({ ageMonths: r.ageMonths, category: 'male', originalAgeMonths: r.originalAgeMonths });
  assert.equal(w.earliestMonths, 60 * 12);
  assert.equal(w.earlyYears, 3);
  assert.equal(w.latestMonths, 66 * 12);
});

test('弹性提前：改革后 61 岁的人，下限仍是 60 而不是 58', () => {
  const r = legalRetireAge({ birthYear: 1970, birthMonth: 6, category: 'male' });
  assert.equal(r.ageMonths, 60 * 12 + 17);
  const w = flexibleWindow({ ageMonths: r.ageMonths, category: 'male', originalAgeMonths: r.originalAgeMonths });
  assert.equal(w.earliestMonths, 60 * 12, '不能低于原法定 60 岁');
  assert.ok(w.earlyYears < 3);
});

test('弹性提前：原 50 岁女职工改革后 55 岁，可提前到 52 岁', () => {
  const r = legalRetireAge({ birthYear: 1990, birthMonth: 1, category: 'female50' });
  assert.equal(r.ageMonths, 55 * 12);
  const w = flexibleWindow({ ageMonths: r.ageMonths, category: 'female50', originalAgeMonths: r.originalAgeMonths });
  assert.equal(w.earliestMonths, 52 * 12);
});

test('城乡居民没有弹性区间', () => {
  assert.equal(flexibleWindow({ ageMonths: 720, category: 'resident', originalAgeMonths: 720 }), null);
});

/* ---------- 最低缴费年限 ---------- */
test('最低缴费年限：2029 年前 15 年，2030 起每年 +6 个月，2039 年 20 年', () => {
  const cases = [[2025, 15], [2028, 15], [2029, 15], [2030, 15.5], [2031, 16],
    [2033, 17], [2035, 18], [2037, 19], [2038, 19.5], [2039, 20], [2045, 20]];
  for (const [y, want] of cases) assert.equal(minYearsFor(y), want, `${y} 年`);
});

test('最低缴费年限：10 年提高 5 年，每年 6 个月，2039 年正好触顶', () => {
  const from = minYearsFor(2029);
  const to = minYearsFor(2039);
  const steps = 2030 - 2029 === 1 ? 10 : 0;
  assert.equal(steps, 10);
  assert.equal((to - from) * 12, steps * 6);
});

test('最低缴费年限：以月为单位与年一致', () => {
  for (const y of [2029, 2030, 2035, 2039]) {
    assert.equal(minMonthsFor(y), Math.round(minYearsFor(y) * 12));
  }
});

test('最低缴费年限表逐行连续，不跳档', () => {
  const rows = minYearsTable(2028, 2042);
  for (let i = 1; i < rows.length; i += 1) {
    const diff = rows[i].years - rows[i - 1].years;
    assert.ok(diff === 0 || diff === 0.5, `${rows[i].year} 跳档 ${diff}`);
  }
});

/* ---------- 参数缺失与非法输入 ---------- */
test('非法出生年月返回 valid:false，不返回 NaN', () => {
  assert.equal(legalRetireAge({ birthYear: 1990, birthMonth: 13, category: 'male' }).valid, false);
  assert.equal(legalRetireAge({ birthYear: 1800, birthMonth: 1, category: 'male' }).valid, false);
  assert.equal(legalRetireAge({ birthYear: 1990, birthMonth: 1, category: 'nope' }).valid, false);
});

test('参数缺失时返回 policy-missing，不退化成默认年龄', () => {
  const r = legalRetireAge({ birthYear: 1990, birthMonth: 1, category: 'male', ladder: null });
  assert.equal(r.valid, true); // policy 层有数据，正常返回
  const bad = legalRetireAge({ birthYear: 1990, birthMonth: 1, category: 'female55', ladder: { key: 'x', baseAge: null } });
  assert.equal(bad.valid, false);
  assert.equal(bad.reason, 'policy-missing');
});

test('阶梯自检：三个类别的起点与官方对照表首行一致', () => {
  assert.equal(buildLadder('male').startYear, 1965);
  assert.equal(buildLadder('female55').startYear, 1970);
  assert.equal(buildLadder('female50').startYear, 1975);
  assert.equal(buildLadder('male').step, 4);
  assert.equal(buildLadder('female50').step, 2);
});

test('格式化：月数转中文年龄', () => {
  assert.equal(formatAge(756), '63 岁');
  assert.equal(formatAge(731), '60 岁 11 个月');
  assert.equal(formatAge(756, 'en'), '63 yr');
  assert.equal(formatAge(731, 'en'), '60 yr 11 mo');
});

test('四种类别都能算出结果', () => {
  for (const cat of CATEGORIES) {
    const r = legalRetireAge({ birthYear: 1992, birthMonth: 8, category: cat });
    assert.equal(r.valid, true, cat);
    assert.ok(r.ageMonths >= 50 * 12 && r.ageMonths <= 63 * 12, cat);
  }
});

/* 财务计算逻辑测试
 *
 * 断言的期望值来源：
 * 1. 房贷——与主流房贷计算器的公开结果对照（100 万 / 4.9% / 30 年 = 5307.27）
 * 2. 等额本金总利息——与闭式解 P·r·(n+1)/2 对照
 * 3. 复利——与教材公式手算值对照
 * 4. 投资终值——与年金终值公式 P(1+i)^n + C((1+i)^n−1)/i 对照
 * 5. 不变量——明细表各期利息之和必须等于总利息，末期余额必须为 0
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  equalPayment,
  equalPrincipal,
  loanSchedule,
  combinedLoanFull,
  prepayment,
  compareMethods,
  simpleInterest,
  compoundInterest,
  demandDeposit,
  compareDeposits,
  investmentGrowth,
  toYears,
  validateInputs,
  monthlyRate,
} from '../src/scripts/logic/finance.js';

const near = (actual, expected, tol = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tol, `期望 ${expected}，实际 ${actual}，差 ${(actual - expected).toFixed(4)}`);

const sum = (rows, key) => rows.reduce((a, b) => a + b[key], 0);

/* ---------------- 等额本息 ---------------- */
test('equalPayment: 100万 / 4.9% / 30 年，月供与总利息与公开计算器一致', () => {
  const r = equalPayment(1000000, 4.9, 360);
  assert.equal(r.valid, true);
  assert.equal(r.months, 360);
  near(r.payment, 5307.27);
  near(r.totalInterest, 910616.19, 0.5);
  near(r.totalPayment, r.totalInterest + 1000000, 0.5);
});

test('equalPayment: 公积金 50万 / 3.1% / 20 年', () => {
  const r = equalPayment(500000, 3.1, 240);
  near(r.payment, 2798.08);
  near(sum(r.rows, 'interest'), r.totalInterest, 1e-6);
});

test('equalPayment: 每期利息 = 上期余额 × 月利率，末期余额归零', () => {
  const r = equalPayment(800000, 4.2, 180);
  const mr = monthlyRate(4.2);
  for (let i = 1; i < r.rows.length; i++) {
    near(r.rows[i].interest, r.rows[i - 1].balance * mr, 0.005);
  }
  near(r.rows[r.rows.length - 1].balance, 0, 1e-6);
  near(sum(r.rows, 'interest'), r.totalInterest, 1e-6);
  near(sum(r.rows, 'principal'), 800000, 1e-6);
});

test('equalPayment: 零利率退化为等分本金，无利息', () => {
  const r = equalPayment(120000, 0, 24);
  near(r.payment, 5000);
  near(r.totalInterest, 0, 1e-9);
});

/* ---------------- 等额本金 ---------------- */
test('equalPrincipal: 100万 / 4.9% / 30 年，首末月与总利息符合闭式解', () => {
  const r = equalPrincipal(1000000, 4.9, 360);
  near(r.payment, 6861.11);
  near(r.lastPayment, 2789.12);
  /* 总利息 = P · r · (n+1) / 2 */
  near(r.totalInterest, (1000000 * 0.049 / 12 * 361) / 2, 0.01);
});

test('equalPrincipal: 月供严格递减，本金每期相等', () => {
  const r = equalPrincipal(600000, 3.9, 120);
  for (let i = 1; i < r.rows.length; i++) {
    assert.ok(r.rows[i].payment < r.rows[i - 1].payment, `第 ${i + 1} 期未递减`);
  }
  const fixed = r.rows[0].principal;
  r.rows.slice(0, -1).forEach((row, i) => near(row.principal, fixed, 1e-6));
  near(r.rows[r.rows.length - 1].balance, 0, 1e-6);
});

test('等额本金总利息恒小于等额本息', () => {
  for (const [P, rate, n] of [[1000000, 4.9, 360], [500000, 3.1, 240], [300000, 5.5, 120]]) {
    const a = equalPayment(P, rate, n);
    const b = equalPrincipal(P, rate, n);
    assert.ok(b.totalInterest < a.totalInterest, `${P}/${rate}/${n} 不符合`);
  }
});

/* ---------------- 组合贷款 ---------------- */
test('combinedLoanFull: 总利息等于两部分之和，明细按期合并', () => {
  const r = combinedLoanFull({
    fund: 600000, fundRate: 3.1,
    commercial: 400000, commercialRate: 4.9,
    months: 360, method: 'equal-payment',
  });
  assert.equal(r.valid, true);
  assert.equal(r.rows.length, 360);
  near(r.totalInterest, r.breakdown[0].totalInterest + r.breakdown[1].totalInterest, 0.02);
  /* 组合贷月供 = 两部分各自月供之和 */
  near(r.payment, equalPayment(600000, 3.1, 360).payment + equalPayment(400000, 4.9, 360).payment, 0.02);
  near(sum(r.rows, 'interest'), r.totalInterest, 1e-6);
});

test('combinedLoanFull: 只有一部分时不报错，等额本金逐期递减', () => {
  const only = combinedLoanFull({ fund: 500000, fundRate: 3.1, months: 240, method: 'equal-payment' });
  near(only.payment, equalPayment(500000, 3.1, 240).payment, 0.01);

  const ep = combinedLoanFull({
    fund: 300000, fundRate: 3.1, commercial: 200000, commercialRate: 4.9,
    months: 120, method: 'equal-principal',
  });
  assert.ok(ep.rows[1].payment < ep.rows[0].payment);
});

/* ---------------- 提前还款 ---------------- */
const base = { principal: 1000000, annualRatePct: 4.9, months: 360, paidPeriods: 60, amount: 200000 };

test('prepayment: 缩短年限——月供基本不变，期数明显减少', () => {
  const r = prepayment({ ...base, method: 'equal-payment', option: 'shorten' });
  assert.equal(r.valid, true);
  assert.ok(r.newMonths < r.remainMonths, '缩短年限应减少期数');
  near(r.newPayment, 5307.27, 5);           // 与原始月供基本一致
  near(r.newPrincipal, r.balance - 200000, 0.01);
  near(r.saved, r.interestBefore - r.interestAfter, 0.01);
  assert.ok(r.saved > 0);
});

test('prepayment: 降低月供——期数不变，月供下降', () => {
  const r = prepayment({ ...base, method: 'equal-payment', option: 'reduce' });
  assert.equal(r.newMonths, r.remainMonths);
  assert.ok(r.newPayment < 5307.27);
  assert.ok(r.saved > 0);
});

test('prepayment: 缩短年限比降低月供更省利息', () => {
  for (const method of ['equal-payment', 'equal-principal']) {
    const s = prepayment({ ...base, method, option: 'shorten' });
    const d = prepayment({ ...base, method, option: 'reduce' });
    assert.ok(s.saved > d.saved, `${method}: 缩期应比降月供省更多`);
  }
});

test('prepayment: 等额本金两种方式都能算出结果', () => {
  const s = prepayment({ ...base, method: 'equal-principal', option: 'shorten' });
  const d = prepayment({ ...base, method: 'equal-principal', option: 'reduce' });
  for (const r of [s, d]) {
    assert.equal(r.valid, true);
    near(r.rows[r.rows.length - 1].balance, 0, 1e-6);
  }
  near(s.newPrincipal, 1000000 - 1000000 / 360 * 60 - 200000, 1);
});

test('prepayment: 还款额超过剩余本金按一次性结清处理', () => {
  const r = prepayment({ ...base, amount: 950000, method: 'equal-payment' });
  assert.equal(r.settled, true);
  assert.equal(r.interestAfter, 0);
  near(r.saved, r.interestBefore, 0.01);
});

test('prepayment: 已还完 / 金额为 0 时明确拒绝', () => {
  assert.equal(prepayment({ ...base, paidPeriods: 360 }).valid, false);
  assert.equal(prepayment({ ...base, amount: 0 }).valid, false);
  assert.equal(prepayment({ ...base, paidPeriods: 360 }).reason, 'paid');
});

/* ---------------- 存款利息 ---------------- */
test('simpleInterest: 10万 / 3% / 2 年 = 6000', () => {
  const r = simpleInterest({ principal: 100000, annualRatePct: 3, value: 2 });
  near(r.interest, 6000);
  near(r.total, 106000);
});

test('compoundInterest: 年复利与月复利的差异符合 (1+r/m)^m', () => {
  const y = compoundInterest({ principal: 100000, annualRatePct: 3, value: 2, perYear: 1 });
  const m = compoundInterest({ principal: 100000, annualRatePct: 3, value: 2, perYear: 12 });
  near(y.total, 100000 * 1.03 ** 2, 0.01);
  near(m.total, 100000 * (1 + 0.03 / 12) ** 24, 0.01);
  assert.ok(m.total > y.total, '复利频率越高终值越大');
  near(m.effectiveAnnualRate, ((1 + 0.03 / 12) ** 12 - 1) * 100, 1e-9);
});

test('compoundInterest: 单利与复利在 1 期内相等', () => {
  const s = simpleInterest({ principal: 50000, annualRatePct: 4, value: 1 });
  const c = compoundInterest({ principal: 50000, annualRatePct: 4, value: 1, perYear: 1 });
  near(s.total, c.total, 1e-9);
});

test('期限单位换算：年 / 月 / 日', () => {
  near(toYears(2, 'year'), 2);
  near(toYears(24, 'month'), 2);
  near(toYears(720, 'day', 360), 2);
  near(toYears(730, 'day', 365), 2);
});

test('demandDeposit: 按季结息比单利略多，日利率按 360 天折算', () => {
  const simple = demandDeposit({ principal: 100000, annualRatePct: 0.3, days: 365, dayBasis: 360, quarterly: false });
  const quarterly = demandDeposit({ principal: 100000, annualRatePct: 0.3, days: 365, dayBasis: 360, quarterly: true });
  near(simple.interest, 100000 * 0.003 / 360 * 365, 0.01);
  assert.ok(quarterly.interest > simple.interest, '按季结息应更多');
  assert.ok(quarterly.interest - simple.interest < 1, '一年内差异应小于 1 元');
});

test('compareDeposits: 多方案各自独立计算，标签保留', () => {
  const rows = compareDeposits([
    { label: 'A', principal: 100000, annualRatePct: 2, value: 3, type: 'simple' },
    { label: 'B', principal: 100000, annualRatePct: 2, value: 3, type: 'compound', perYear: 12 },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].label, 'A');
  assert.ok(rows[1].total > rows[0].total);
});

/* ---------------- 复利投资 ---------------- */
test('investmentGrowth: 纯本金年复利 = P(1+r)^n', () => {
  const r = investmentGrowth({ initial: 10000, monthly: 0, annualRatePct: 6, years: 10, perYear: 1 });
  near(r.finalAmount, 10000 * 1.06 ** 10, 0.01);
});

test('investmentGrowth: 本金 + 月投与年金终值公式一致', () => {
  const r = investmentGrowth({ initial: 10000, monthly: 500, annualRatePct: 6, years: 10, perYear: 12 });
  const i = 0.06 / 12, n = 120;
  const expected = 10000 * (1 + i) ** n + 500 * ((1 + i) ** n - 1) / i;
  near(r.finalAmount, expected, 0.02);
  near(r.totalInvested, 10000 + 500 * 120, 1e-9);
  near(r.earnings, r.finalAmount - r.totalInvested, 1e-9);
});

test('investmentGrowth: 零利率时终值等于总投入', () => {
  const r = investmentGrowth({ initial: 5000, monthly: 300, annualRatePct: 0, years: 5, perYear: 12 });
  near(r.finalAmount, 5000 + 300 * 60, 1e-9);
  near(r.earnings, 0, 1e-9);
});

test('investmentGrowth: 复利频率越高终值越大', () => {
  const a = investmentGrowth({ initial: 100000, monthly: 0, annualRatePct: 5, years: 20, perYear: 1 });
  const b = investmentGrowth({ initial: 100000, monthly: 0, annualRatePct: 5, years: 20, perYear: 12 });
  const c = investmentGrowth({ initial: 100000, monthly: 0, annualRatePct: 5, years: 20, perYear: 365 });
  assert.ok(b.finalAmount > a.finalAmount);
  assert.ok(c.finalAmount > b.finalAmount);
});

test('investmentGrowth: 曲线最后一个点等于终值，且点数为抽样后的长度', () => {
  const r = investmentGrowth({ initial: 20000, monthly: 1000, annualRatePct: 7, years: 30, perYear: 12 });
  const last = r.series[r.series.length - 1];
  near(last.amount, r.finalAmount, 0.02);
  near(last.invested, r.totalInvested, 0.02);
  assert.ok(r.series.length <= 130, `点数过多：${r.series.length}`);
  assert.equal(r.series[0].amount, 20000);
});

test('investmentGrowth: 本金与月投都为 0 时明确拒绝', () => {
  assert.equal(investmentGrowth({ initial: 0, monthly: 0, annualRatePct: 5, years: 10 }).valid, false);
});

/* ---------------- 对比与校验 ---------------- */
test('compareMethods: 两法差异等于各自总利息之差', () => {
  const c = compareMethods(1000000, 4.9, 360);
  assert.equal(c.valid, true);
  near(c.interestDiff, c.equalPayment.totalInterest - c.equalPrincipal.totalInterest, 0.01);
  assert.ok(c.interestDiff > 0);
});

test('validateInputs: 空值 / 越界 / 非数字都能报出来', () => {
  assert.equal(validateInputs([{ key: 'a', value: 5, min: 1, max: 10 }]).ok, true);
  const r = validateInputs([
    { key: 'empty', value: '' },
    { key: 'small', value: 0.5, min: 1 },
    { key: 'big', value: 99, max: 50 },
    { key: 'nan', value: 'abc' },
  ]);
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.key), ['empty', 'small', 'big', 'nan']);
});

test('异常输入不会返回 NaN', () => {
  for (const fn of [
    () => equalPayment(0, 4.9, 360),
    () => equalPayment(-1, 4.9, 360),
    () => equalPayment(100000, 4.9, 0),
    () => simpleInterest({ principal: 0, annualRatePct: 3, value: 1 }),
    () => compoundInterest({ principal: 1000, annualRatePct: 3, value: 1, perYear: 0 }),
  ]) {
    const r = fn();
    assert.equal(r.valid, false);
    assert.equal(r.reason, 'input');
  }
});

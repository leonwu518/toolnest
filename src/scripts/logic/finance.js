/* 财务计算纯逻辑
 *
 * 只做数学，不碰 DOM，方便 node --test 直接验证。
 * 所有金额单位为「元」，利率入参为「年利率百分数」（如 4.9 表示 4.9%）。
 *
 * 三条约定，全模块统一：
 * 1. 逐期迭代计算，末期做余额平衡修正——不用闭式公式直接乘期数，
 *    否则浮点误差会在最后一期攒出几块钱的假余额。
 * 2. 总利息一律用各期利息求和，不用「月供 × 期数 − 本金」，
 *    后者在末期修正后会和明细表对不上。
 * 3. 任何算不出的情况返回 { valid: false, reason }，不返回 NaN 或 0 假装修好了。
 */

/** 去掉浮点尾数（110.00000000000001 → 110） */
export const clean = (v) => Number(Number(v).toPrecision(12));

/** 保留 n 位小数，返回数字 */
export const round = (v, n = 2) => {
  const f = 10 ** n;
  return Math.round((Number(v) + Number.EPSILON) * f) / f;
};

/** 年利率百分数 → 月利率小数 */
export const monthlyRate = (annualRatePct) => Number(annualRatePct) / 100 / 12;

const sum = (arr, key) => arr.reduce((a, b) => a + (key ? b[key] : b), 0);

/* ============================================================
 * 一、房贷
 * ============================================================ */

/**
 * 等额本息：每月还款额固定，前期利息占比高。
 * M = P·r·(1+r)^n / ((1+r)^n − 1)
 */
export function equalPayment(principal, annualRatePct, months) {
  const P = Number(principal);
  const n = Math.round(Number(months));
  const r = monthlyRate(annualRatePct);
  if (!(P > 0) || !(n > 0)) return { valid: false, reason: 'input' };

  const factor = Math.pow(1 + r, n);
  const payment = r === 0 ? P / n : (P * r * factor) / (factor - 1);

  const rows = [];
  let balance = P;
  for (let k = 1; k <= n; k++) {
    const interest = balance * r;
    const isLast = k === n;
    const principalPart = isLast ? balance : payment - interest;
    const pay = isLast ? balance + interest : payment;
    balance = Math.max(0, balance - principalPart);
    rows.push({ period: k, payment: pay, principal: principalPart, interest, balance });
  }

  return {
    valid: true,
    method: 'equal-payment',
    payment: rows[0].payment,
    totalPayment: sum(rows, 'payment'),
    totalInterest: sum(rows, 'interest'),
    months: n,
    rows,
  };
}

/**
 * 等额本金：每月还的本金固定，月供逐月递减，总利息比等额本息少。
 * 每期利息 = 剩余本金 × r
 */
export function equalPrincipal(principal, annualRatePct, months) {
  const P = Number(principal);
  const n = Math.round(Number(months));
  const r = monthlyRate(annualRatePct);
  if (!(P > 0) || !(n > 0)) return { valid: false, reason: 'input' };

  const fixedPrincipal = P / n;
  const rows = [];
  let balance = P;
  for (let k = 1; k <= n; k++) {
    const interest = balance * r;
    const isLast = k === n;
    const principalPart = isLast ? balance : fixedPrincipal;
    const pay = principalPart + interest;
    balance = Math.max(0, balance - principalPart);
    rows.push({ period: k, payment: pay, principal: principalPart, interest, balance });
  }

  return {
    valid: true,
    method: 'equal-principal',
    payment: rows[0].payment,
    lastPayment: rows[n - 1].payment,
    paymentDrop: rows[0].payment - rows[n - 1].payment,
    totalPayment: sum(rows, 'payment'),
    totalInterest: sum(rows, 'interest'),
    months: n,
    rows,
  };
}

/** 按还款方式分派 */
export function loanSchedule(principal, annualRatePct, months, method = 'equal-payment') {
  return method === 'equal-principal'
    ? equalPrincipal(principal, annualRatePct, months)
    : equalPayment(principal, annualRatePct, months);
}

/**
 * 把多笔贷款的逐期明细按期合并（组合贷、多笔叠加都用它）
 * 各笔必须期数相同——银行对组合贷也是这样要求的。
 */
export function mergeSchedules(list = []) {
  const valid = list.filter((r) => r && r.valid);
  if (!valid.length) return { valid: false, reason: 'input' };
  const n = valid[0].months;
  if (valid.some((r) => r.months !== n)) return { valid: false, reason: 'term-mismatch' };

  const rows = [];
  for (let k = 0; k < n; k++) {
    let payment = 0, principal = 0, interest = 0, balance = 0;
    for (const r of valid) {
      const row = r.rows[k];
      if (!row) continue;
      payment += row.payment;
      principal += row.principal;
      interest += row.interest;
      balance += row.balance;
    }
    rows.push({ period: k + 1, payment, principal, interest, balance });
  }

  return {
    valid: true,
    months: n,
    rows,
    payment: rows[0].payment,
    lastPayment: rows[n - 1].payment,
    totalPayment: sum(rows, 'payment'),
    totalInterest: sum(rows, 'interest'),
    totalPrincipal: sum(rows, 'principal'),
  };
}

/**
 * 组合贷款完整计算：两块分别算，再按期合并明细。
 * rates: { fund, commercial } 为年利率百分数
 */
export function combinedLoanFull({ fund = 0, commercial = 0, fundRate, commercialRate, months, method = 'equal-payment' }) {
  const blocks = [];
  if (Number(fund) > 0) blocks.push({ key: 'fund', principal: Number(fund), rate: Number(fundRate), months });
  if (Number(commercial) > 0) blocks.push({ key: 'commercial', principal: Number(commercial), rate: Number(commercialRate), months });
  if (!blocks.length) return { valid: false, reason: 'input' };

  const results = blocks.map((b) => ({ ...b, ...loanSchedule(b.principal, b.rate, months, method) }));
  if (results.some((r) => !r.valid)) return { valid: false, reason: 'input' };

  const n = Math.round(Number(months));
  const rows = [];
  for (let k = 0; k < n; k++) {
    let payment = 0, principal = 0, interest = 0, balance = 0;
    for (const r of results) {
      const row = r.rows[k];
      if (!row) continue;
      payment += row.payment;
      principal += row.principal;
      interest += row.interest;
      balance += row.balance;
    }
    rows.push({ period: k + 1, payment, principal, interest, balance });
  }

  const totalInterest = sum(rows, 'interest');
  return {
    valid: true,
    method,
    rows,
    months: n,
    totalPayment: sum(rows, 'payment'),
    totalInterest,
    /* 分项：利息各算各的，不能拿总额反推 */
    breakdown: results.map((r) => ({
      key: r.key,
      principal: r.principal,
      rate: r.rate,
      totalInterest: r.totalInterest,
      firstPayment: method === 'equal-principal' ? r.rows[0].payment : r.payment,
    })),
    payment: rows[0]?.payment || 0,
    lastPayment: rows[n - 1]?.payment || 0,
  };
}

/**
 * 提前还款模拟
 *
 * 两种处理方式：
 *   shorten  月供不变，缩短剩余年限
 *   reduce   年限不变，降低月供
 *
 * 节省利息 = 原计划剩余各期利息之和 − 新计划各期利息之和。
 * 注意：提前还掉的那笔钱本身不生息，所以它「省下的利息」已包含在上述差值里，
 * 不要再额外加一遍。
 */
export function prepayment({
  principal,
  annualRatePct,
  months,
  paidPeriods,
  method = 'equal-payment',
  amount,
  option = 'shorten',
}) {
  const P = Number(principal);
  const n = Math.round(Number(months));
  const paid = Math.round(Number(paidPeriods));
  const extra = Number(amount);
  const r = monthlyRate(annualRatePct);

  if (!(P > 0) || !(n > 0)) return { valid: false, reason: 'input' };
  if (!(paid >= 0) || paid >= n) return { valid: false, reason: 'paid' };
  if (!(extra > 0)) return { valid: false, reason: 'amount' };

  const original = loanSchedule(P, annualRatePct, n, method);
  /* 已还 paid 期后，下一期是第 paid+1 期 */
  const balance = paid === 0 ? P : original.rows[paid - 1].balance;
  const remainMonths = n - paid;
  const interestBefore = sum(original.rows.slice(paid), 'interest');
  const nextPayment = original.rows[paid].payment;

  /* 还款额超过剩余本金，按一次性结清处理 */
  const settled = extra >= balance;
  const newPrincipal = settled ? 0 : balance - extra;

  if (settled) {
    return {
      valid: true,
      settled: true,
      balance,
      interestBefore,
      interestAfter: 0,
      saved: interestBefore,
      newMonths: 0,
      newPayment: 0,
      paidPeriods: paid,
      remainMonths,
      rows: [],
    };
  }

  let newMonths;
  let next;

  if (method === 'equal-payment') {
    if (option === 'shorten') {
      /* 月供不变，求还能还几期：n' = ln(M / (M − P'·r)) / ln(1+r) */
      if (r === 0) {
        newMonths = Math.ceil(newPrincipal / nextPayment);
      } else {
        const denom = nextPayment - newPrincipal * r;
        if (denom <= 0) return { valid: false, reason: 'payment-too-low' };
        newMonths = Math.ceil(Math.log(nextPayment / denom) / Math.log(1 + r));
      }
      newMonths = Math.max(1, newMonths);
    } else {
      newMonths = remainMonths;
    }
    next = equalPayment(newPrincipal, annualRatePct, newMonths);
  } else {
    /* 等额本金：原计划每期本金固定，缩短年限时按原节奏推算剩余期数 */
    const perPeriod = P / n;
    if (option === 'shorten') {
      newMonths = Math.max(1, Math.ceil(newPrincipal / perPeriod));
    } else {
      newMonths = remainMonths;
    }
    next = equalPrincipal(newPrincipal, annualRatePct, newMonths);
  }

  if (!next.valid) return { valid: false, reason: 'input' };

  return {
    valid: true,
    settled: false,
    balance,
    newPrincipal,
    interestBefore,
    interestAfter: next.totalInterest,
    saved: interestBefore - next.totalInterest,
    newMonths,
    /* 等额本金的月供逐月递减，这里给「新月供的首期」 */
    newPayment: next.rows[0].payment,
    newLastPayment: next.rows[next.rows.length - 1].payment,
    monthsShortened: remainMonths - newMonths,
    paidPeriods: paid,
    remainMonths,
    rows: next.rows,
  };
}

/* ============================================================
 * 二、存款利息
 * ============================================================ */

/** 期限换算成年 */
export function toYears(value, unit, dayBasis = 360) {
  const v = Number(value);
  if (!(v > 0)) return 0;
  if (unit === 'day') return v / dayBasis;
  if (unit === 'month') return v / 12;
  return v;
}

/**
 * 单利：I = P · r · t
 * 定期整存整取到期一次性付息就是这种。
 */
export function simpleInterest({ principal, annualRatePct, value, unit = 'year', dayBasis = 360 }) {
  const P = Number(principal);
  const rate = Number(annualRatePct) / 100;
  const years = toYears(value, unit, dayBasis);
  if (!(P > 0) || !(rate >= 0) || !(years > 0)) return { valid: false, reason: 'input' };
  const interest = P * rate * years;
  return { valid: true, principal: P, interest, total: P + interest, years };
}

/**
 * 复利：A = P · (1 + r/m)^(m·t)
 * perYear 为每年复利次数：1 年 / 4 季 / 12 月 / 365 日
 */
export function compoundInterest({ principal, annualRatePct, value, unit = 'year', perYear = 1, dayBasis = 360 }) {
  const P = Number(principal);
  const rate = Number(annualRatePct) / 100;
  const years = toYears(value, unit, dayBasis);
  const m = Number(perYear);
  if (!(P > 0) || !(rate >= 0) || !(years > 0) || !(m > 0)) return { valid: false, reason: 'input' };
  const periods = m * years;
  const total = P * Math.pow(1 + rate / m, periods);
  return {
    valid: true,
    principal: P,
    interest: total - P,
    total,
    years,
    periods,
    effectiveAnnualRate: (Math.pow(1 + rate / m, m) - 1) * 100,
  };
}

/**
 * 活期存款
 * 国内活期按季结息（3/6/9/12 月 20 日），利息计入本金，实际是复利。
 * 这里按 90 天一期近似，最后一期按剩余天数结算，误差在几天利息内。
 */
export function demandDeposit({ principal, annualRatePct, days, dayBasis = 360, quarterly = true }) {
  const P = Number(principal);
  const rate = Number(annualRatePct) / 100;
  const d = Math.round(Number(days));
  if (!(P > 0) || !(rate >= 0) || !(d > 0)) return { valid: false, reason: 'input' };

  const dailyRate = rate / dayBasis;
  if (!quarterly) {
    const interest = P * dailyRate * d;
    return { valid: true, principal: P, interest, total: P + interest, periods: 1, dailyRate };
  }

  const periodDays = 90;
  const rows = [];
  let balance = P;
  let left = d;
  let idx = 1;
  while (left > 0) {
    const span = Math.min(periodDays, left);
    const interest = balance * dailyRate * span;
    balance += interest;
    rows.push({ period: idx++, days: span, interest, balance });
    left -= span;
  }
  return {
    valid: true,
    principal: P,
    interest: balance - P,
    total: balance,
    periods: rows.length,
    dailyRate,
    rows,
  };
}

/**
 * 多方案对比：每个方案独立算，返回同一张表
 * plan: { label, principal, annualRatePct, value, unit, type: 'simple'|'compound', perYear, dayBasis }
 */
export function compareDeposits(plans = []) {
  return plans.map((p) => {
    const base = { label: p.label };
    const r =
      p.type === 'compound'
        ? compoundInterest({ ...p, perYear: p.perYear || 1 })
        : simpleInterest(p);
    return r.valid ? { ...base, ...r } : { ...base, valid: false, reason: r.reason };
  });
}

/* ============================================================
 * 三、复利投资（本金 + 每月追加）
 * ============================================================ */

/**
 * 每月追加的复利增长
 *
 * 复利频率与追加频率不一致时，先把年利率折算成等效月利率：
 *   i = (1 + r/m)^(m/12) − 1
 * 这样任意复利频率都能逐月迭代，且与「按 m 次复利」的年末结果一致。
 *
 * 追加时点按月末计（当月不计息），比月初追加保守，写进页面说明。
 */
export function investmentGrowth({ initial = 0, monthly = 0, annualRatePct = 0, years = 0, perYear = 12 }) {
  const P0 = Number(initial);
  const C = Number(monthly);
  const rate = Number(annualRatePct) / 100;
  const y = Number(years);
  const m = Number(perYear);
  if (!(y > 0) || !(m > 0)) return { valid: false, reason: 'input' };
  if (!(P0 >= 0) || !(C >= 0) || !(rate >= 0)) return { valid: false, reason: 'input' };
  if (P0 === 0 && C === 0) return { valid: false, reason: 'empty' };

  const months = Math.round(y * 12);
  const i = Math.pow(1 + rate / m, m / 12) - 1;

  /* 按月抽样存点，期数多时图表不至于上千个点 */
  const step = months > 120 ? Math.ceil(months / 120) : 1;

  const series = [];
  const milestones = [];
  let balance = P0;
  let invested = P0;
  series.push({ month: 0, invested, amount: balance, earnings: 0 });

  for (let k = 1; k <= months; k++) {
    balance = balance * (1 + i) + C;
    invested += C;
    if (k % step === 0 || k === months) {
      series.push({ month: k, invested, amount: balance, earnings: balance - invested });
    }
    /* 整年单独记一份：图表按抽样画，表格按整年列，两者口径不同 */
    if (k % 12 === 0) {
      milestones.push({ year: k / 12, invested, amount: balance, earnings: balance - invested });
    }
  }

  return {
    valid: true,
    months,
    monthlyRate: i,
    totalInvested: invested,
    finalAmount: balance,
    earnings: balance - invested,
    /* 收益里有多少来自复利本身（本金产生的利息再投资） */
    multiple: invested > 0 ? balance / invested : 0,
    series,
    milestones,
  };
}

/* ============================================================
 * 四、工具函数
 * ============================================================ */

/** 生成等额本息/等额本金的关键指标对比 */
export function compareMethods(principal, annualRatePct, months) {
  const a = equalPayment(principal, annualRatePct, months);
  const b = equalPrincipal(principal, annualRatePct, months);
  if (!a.valid || !b.valid) return { valid: false, reason: 'input' };
  return {
    valid: true,
    equalPayment: {
      payment: a.payment,
      totalPayment: a.totalPayment,
      totalInterest: a.totalInterest,
    },
    equalPrincipal: {
      firstPayment: b.payment,
      lastPayment: b.lastPayment,
      totalPayment: b.totalPayment,
      totalInterest: b.totalInterest,
    },
    interestDiff: a.totalInterest - b.totalInterest,
  };
}

/** 输入合法性：返回 { ok, errors: [] } */
export function validateInputs(rules = []) {
  const errors = [];
  for (const r of rules) {
    const v = Number(r.value);
    if (r.required !== false && (r.value === '' || r.value === null || r.value === undefined)) {
      errors.push({ key: r.key, reason: 'empty' });
      continue;
    }
    if (!Number.isFinite(v)) { errors.push({ key: r.key, reason: 'nan' }); continue; }
    if (r.min !== undefined && v < r.min) errors.push({ key: r.key, reason: 'min', min: r.min });
    if (r.max !== undefined && v > r.max) errors.push({ key: r.key, reason: 'max', max: r.max });
  }
  return { ok: errors.length === 0, errors };
}

export { clean as cleanNumber };

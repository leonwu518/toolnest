/**
 * 退休年龄与缴费年限：纯逻辑，不碰 DOM
 *
 * 两条约定写在最前面，后面的函数都按这个来：
 *
 * 1. 内部一律用「月」为单位做算术（ageMonths / delayMonths），
 *    只有在输出给人看的时候才转成「X 岁 Y 个月」。
 *    用「年」做中间量会在 60.0833 这种地方丢掉精度，女工人每 2 个月延 1 个月时必然出错。
 *
 * 2. 所有政策数值都从 policy 层读，不在本文件里写死年龄。
 *    参数缺失时返回 null 或 { valid:false }，绝不回退到某个「差不多的默认值」。
 */

import { paramValue } from '../../data/social-security/policy/index.js';

export const CATEGORIES = ['male', 'female55', 'female50', 'resident'];

const CATEGORY_LABEL = {
  male: '男职工',
  female55: '女职工（原法定 55 周岁，管理技术岗）',
  female50: '女职工（原法定 50 周岁，生产操作岗）',
  resident: '城乡居民',
};

/** 从政策参数组装延迟阶梯；任何一项缺失就返回 null，由调用方报「参数待核实」 */
export function buildLadder(key) {
  if (key === 'resident') {
    const base = paramValue({ region: 'CN', policyType: 'retirement_age', name: 'resident.base_age' });
    if (base === null) return null;
    return { key, baseAge: base, startYear: null, step: null, maxDelay: 0, noDelay: true };
  }
  const get = (suffix) => paramValue({ region: 'CN', policyType: 'retirement_age', name: `${key}.${suffix}` });
  const baseAge = get('base_age');
  const startYear = get('start_year');
  const step = get('step_months');
  const maxDelay = get('max_delay_months');
  if ([baseAge, startYear, step, maxDelay].some((v) => v === null)) return null;
  return { key, baseAge, startYear, step, maxDelay, noDelay: false };
}

/**
 * 法定退休年龄
 *
 * offset     = (出生年 − 起点年) × 12 + (出生月 − 1)
 * k          = floor(offset / 步长) + 1
 * 延迟月数    = min(k, 上限)
 *
 * 起点年是「2025 年 1 月首次达到原法定年龄的那批人」的出生年，不是改革开始年：
 * 男 60 岁 → 1965；女 55 岁 → 1970；女 50 岁 → 1975。
 * 这三组数字与官方对照表首行一致，tests/retirement.test.js 里逐项对过。
 */
export function legalRetireAge({ birthYear, birthMonth, category, ladder = null }) {
  if (!Number.isInteger(birthYear) || !Number.isInteger(birthMonth) || birthMonth < 1 || birthMonth > 12) {
    return { valid: false, reason: 'invalid-birth' };
  }
  if (!CATEGORIES.includes(category)) return { valid: false, reason: 'invalid-category' };
  if (birthYear < 1900 || birthYear > 2100) return { valid: false, reason: 'birth-out-of-range' };

  const rules = ladder || buildLadder(category);
  if (!rules) return { valid: false, reason: 'policy-missing', category };
  /* 传进来的 ladder 也要验：残一条就会算出「0 岁退休」这种荒谬结果，
   * 而 0 是个合法数字，不报错、不抛异常，只是静静给出错数。 */
  const complete = rules.noDelay
    ? Number.isFinite(rules.baseAge)
    : [rules.baseAge, rules.startYear, rules.step, rules.maxDelay].every((v) => Number.isFinite(v)) && rules.step > 0;
  if (!complete) return { valid: false, reason: 'policy-missing', category };

  const originalAgeMonths = rules.baseAge * 12;
  if (rules.noDelay) {
    return {
      valid: true,
      category,
      categoryLabel: CATEGORY_LABEL[category],
      originalAgeMonths,
      delayMonths: 0,
      ageMonths: originalAgeMonths,
      noDelay: true,
      ...retireYearMonth(birthYear, birthMonth, originalAgeMonths),
    };
  }

  const offset = (birthYear - rules.startYear) * 12 + (birthMonth - 1);
  let delayMonths = 0;
  if (offset >= 0) {
    const k = Math.floor(offset / rules.step) + 1;
    delayMonths = Math.min(k, rules.maxDelay);
  }
  const ageMonths = originalAgeMonths + delayMonths;

  return {
    valid: true,
    category,
    categoryLabel: CATEGORY_LABEL[category],
    originalAgeMonths,
    delayMonths,
    ageMonths,
    noDelay: false,
    ...retireYearMonth(birthYear, birthMonth, ageMonths),
  };
}

/** 出生年月 + 年龄月数 → 退休年月 */
export function retireYearMonth(birthYear, birthMonth, ageMonths) {
  const total = birthYear * 12 + (birthMonth - 1) + ageMonths;
  return { retireYear: Math.floor(total / 12), retireMonth: (total % 12) + 1 };
}

/** 月数 → 「63 岁」/「60 岁 11 个月」 */
export function formatAge(ageMonths, lang = 'zh') {
  if (!Number.isFinite(ageMonths)) return '—';
  const y = Math.floor(ageMonths / 12);
  const m = ageMonths % 12;
  if (lang === 'zh') return m ? `${y} 岁 ${m} 个月` : `${y} 岁`;
  return m ? `${y} yr ${m} mo` : `${y} yr`;
}

/** 年月 → 「2039 年 6 月」 */
export function formatYM(year, month, lang = 'zh') {
  if (!Number.isFinite(year) || !Number.isFinite(month)) return '—';
  return lang === 'zh'
    ? `${year} 年 ${month} 月`
    : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]} ${year}`;
}

/**
 * 弹性退休区间
 *
 * 提前的下限不是「改革后年龄 − 3 年」，而是「改革后年龄 − 3 年」与「原法定年龄」取大者：
 * 政策原文是「提前时间最长不超过三年，且退休年龄不得低于原法定退休年龄」，
 * 两个条件同时成立，所以只能取交集。改革后 61 岁的人，提前 3 年到 58 岁是违规的，下限仍是 60。
 *
 * 城乡居民不适用弹性退休，返回 null。
 */
export function flexibleWindow({ ageMonths, category, originalAgeMonths, ladder = null }) {
  const rules = ladder || buildLadder(category);
  if (!rules || rules.noDelay) return null;
  const maxEarly = paramValue({ region: 'CN', policyType: 'retirement_age', name: 'flexible_early.max_years' });
  const maxLate = paramValue({ region: 'CN', policyType: 'retirement_age', name: 'flexible_delay.max_years' });
  if (maxEarly === null || maxLate === null) return null;

  const floor = Math.max(originalAgeMonths, ageMonths - maxEarly * 12);
  const ceil = ageMonths + maxLate * 12;
  return {
    earliestMonths: floor,
    latestMonths: ceil,
    canEarly: floor < ageMonths,
    earlyYears: (ageMonths - floor) / 12,
    lateYears: maxLate,
  };
}

/** 某退休年份对应的最低缴费年限（年）。查不到参数返回 null */
export function minYearsFor(retireYear) {
  const baseline = paramValue({ region: 'CN', policyType: 'pension', name: 'min_years.baseline' });
  const stepStart = paramValue({ region: 'CN', policyType: 'pension', name: 'min_years.step_start_year' });
  const stepPerYear = paramValue({ region: 'CN', policyType: 'pension', name: 'min_years.step_per_year' });
  const cap = paramValue({ region: 'CN', policyType: 'pension', name: 'min_years.cap' });
  if ([baseline, stepStart, stepPerYear, cap].some((v) => v === null)) return null;
  if (!Number.isFinite(retireYear)) return null;

  const beforeStart = stepStart - 1;
  if (retireYear <= beforeStart) return baseline;
  return Math.min(cap, baseline + (retireYear - beforeStart) * stepPerYear);
}

/** 同上，换成「月」，供逐月迭代用 */
export function minMonthsFor(retireYear) {
  const y = minYearsFor(retireYear);
  return y === null ? null : Math.round(y * 12);
}

/** 逐年展开最低缴费年限表，供页面画表格 */
export function minYearsTable(fromYear, toYear) {
  const rows = [];
  for (let y = fromYear; y <= toYear; y += 1) {
    const years = minYearsFor(y);
    if (years === null) return null;
    rows.push({ year: y, years, months: Math.round(years * 12) });
  }
  return rows;
}

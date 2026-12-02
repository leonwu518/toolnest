/**
 * 缴费年限 / 断缴 / 医保退休年限：纯逻辑
 *
 * 三条约定：
 *
 * 1. 全部换算成「月序号」做算术（ym = 年 × 12 + 月 − 1），不出现 18.5 年这种小数。
 *    年限一年差 12 个月，用小数做中间量必然在边界上错一个月。
 *
 * 2. 累加是逐月迭代，遇到断缴区间跳过。不用「除法估算」，因为断缴区间与
 *    退休日期可能相交，估算法在那种情况下会多算或少算，而且看不出错。
 *
 * 3. 医保和养老分开算，各自有各自的年限口径。把两者混成一个「社保年限」，
 *    是本模块最不能犯的错——它们是两套制度、两套补缴规则。
 */

import { minMonthsFor, minYearsFor } from './retirement.js';
import { paramValue, resolvePersonParam, resolveParam, POLICY_AS_OF } from '../../data/social-security/policy/index.js';

export const toYM = (year, month) => year * 12 + (month - 1);
export const fromYM = (ym) => ({ year: Math.floor(ym / 12), month: (ym % 12) + 1 });
export const ymToLabel = (ym, lang = 'zh') => {
  const { year, month } = fromYM(ym);
  return lang === 'zh'
    ? `${year} 年 ${month} 月`
    : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]} ${year}`;
};

/** 月数 → { years, months }，用于「还需 2 年 4 个月」这种输出 */
export function splitMonths(total) {
  const n = Math.max(0, Math.round(Number(total) || 0));
  return { years: Math.floor(n / 12), months: n % 12, total: n };
}

/** 校验断缴区间：起点不得晚于终点，且不得是未来才发生的区间（那是「预计中断」） */
export function normalizeGaps(gaps = []) {
  const out = [];
  for (const g of gaps) {
    if (!g) continue;
    const a = Number(g.fromYM);
    const b = Number(g.toYM);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (b < a) return { valid: false, reason: 'gap-reversed', gap: g };
    out.push({ from: a, to: b });
  }
  out.sort((x, y) => x.from - y.from);
  /* 相邻重叠区间合并，否则「跳过断缴」的判定会把重叠段重复扣一次 */
  const merged = [];
  for (const g of out) {
    const last = merged[merged.length - 1];
    if (last && g.from <= last.to + 1) last.to = Math.max(last.to, g.to);
    else merged.push({ ...g });
  }
  return { valid: true, gaps: merged };
}

const inGap = (ym, gaps) => gaps.some((g) => ym >= g.from && ym <= g.to);

/**
 * 从 fromYM 当月起逐月累加，跳过错缴区间，累计到 needMonths 的那个月
 * @returns {number|null} 达到的月序号；needMonths<=0 时返回 fromYM；超过 100 年返回 null
 */
export function reachYM({ fromYM: start, needMonths, gaps = [] }) {
  if (!Number.isFinite(start)) return null;
  if (!Number.isFinite(needMonths)) return null;
  if (needMonths <= 0) return start;
  let ym = start;
  let count = 0;
  const limit = start + 1200;
  while (ym <= limit) {
    if (!inGap(ym, gaps)) {
      count += 1;
      if (count >= needMonths) return ym;
    }
    ym += 1;
  }
  return null;
}

/**
 * 缴费年限主分析
 *
 * @param {object} p
 * @param {number} p.actualMonths   实际缴费月数（用户填）
 * @param {number} p.deemedMonths   视同缴费月数（用户填，需经办机构认定）
 * @param {number} p.resumeYM       预计从哪个月开始继续缴
 * @param {number} p.retireYM       预计退休年月（来自退休年龄计算器）
 * @param {Array}  p.gaps           断缴区间 [{fromYM,toYM}]
 */
export function analyzeContribution({ actualMonths = 0, deemedMonths = 0, resumeYM, retireYM, gaps = [] }) {
  const g = normalizeGaps(gaps);
  if (!g.valid) return { valid: false, reason: g.reason };

  const actual = Math.max(0, Math.round(Number(actualMonths) || 0));
  const deemed = Math.max(0, Math.round(Number(deemedMonths) || 0));
  const total = actual + deemed;

  const retireYear = Number.isFinite(retireYM) ? fromYM(retireYM).year : null;
  const minMonths = retireYear === null ? null : minMonthsFor(retireYear);
  if (minMonths === null) return { valid: false, reason: 'policy-missing' };

  const gapMonths = Math.max(0, minMonths - total);

  /* 已达最低年限：不需要再缴，但要区分「现在够」和「到退休时仍够」——
   * 标准会随退休年份抬高，2030 年后退休的人今年够了不代表退休时够。 */
  if (gapMonths === 0) {
    return {
      valid: true,
      satisfied: true,
      actual, deemed, total, minMonths,
      minYears: minMonths / 12,
      retireYear,
      gapMonths: 0,
      reachYM: null,
      reachBeforeRetire: true,
      surplusMonths: total - minMonths,
      gaps: g.gaps,
    };
  }

  const reached = reachYM({ fromYM: resumeYM, needMonths: gapMonths, gaps: g.gaps });
  const reachBeforeRetire = reached !== null && Number.isFinite(retireYM) ? reached <= retireYM : null;

  return {
    valid: true,
    satisfied: false,
    actual, deemed, total, minMonths,
    minYears: minMonths / 12,
    retireYear,
    gapMonths,
    gapSplit: splitMonths(gapMonths),
    reachYM: reached,
    reachBeforeRetire,
    shortAtRetireMonths: reachBeforeRetire === false ? gapMonths - monthsBetween(resumeYM, retireYM, g.gaps) : 0,
    gaps: g.gaps,
  };
}

/** 两个月序号之间（含首含尾）实际可缴费的月数 */
export function monthsBetween(from, to, gaps = []) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 0;
  let n = 0;
  for (let ym = from; ym <= to; ym += 1) if (!inGap(ym, gaps)) n += 1;
  return n;
}

/**
 * 多方案比较：区别只在「从哪个月开始续缴」
 * 社保没有「多缴几份」这回事，方案维度只能是时间。
 */
export function comparePlans({ actualMonths, deemedMonths, retireYM, gaps, planYMs = [] }) {
  const results = planYMs.map((ym, i) => {
    const r = analyzeContribution({ actualMonths, deemedMonths, resumeYM: ym, retireYM, gaps });
    return { index: i, startYM: ym, ...r };
  });
  const base = results[0];
  return results.map((r, i) => ({
    ...r,
    deltaMonths: i === 0 || !base.valid || !r.valid || r.reachYM === null || base.reachYM === null
      ? 0
      : r.reachYM - base.reachYM,
  }));
}

/**
 * 医保退休年限
 *
 * 厦门的两条是「同时满足」：本市实际满 10 年 且 累计男 25 / 女 20。
 * 所以缺口取两者的大者，而不是相加。
 *
 * 提前退休：法规只说「递减计算，但不得低于 15 年」，没有公开公式。
 * 这种情况返回 { supported:false }，页面给核实提示，不猜。
 */
export function medicalGap({ region, gender, localActualMonths = 0, totalMonths = 0, earlyRetire = false, asOf = POLICY_AS_OF }) {
  const totalParam = resolvePersonParam({
    region, policyType: 'medical_insurance',
    nameCandidates: [`retire_min_years.total_${gender}`, 'retire_min_years.total'],
    gender, asOf,
  });
  const localParam = resolveParam({ region, policyType: 'medical_insurance', name: 'retire_min_years.local_actual', asOf });
  if (!totalParam || !localParam) {
    return { valid: false, reason: 'policy-missing', region };
  }

  const requiredTotalMonths = Math.round(totalParam.value * 12);
  const requiredLocalMonths = Math.round(localParam.value * 12);
  const total = Math.max(0, Math.round(Number(totalMonths) || 0));
  const local = Math.max(0, Math.round(Number(localActualMonths) || 0));

  const gapTotal = Math.max(0, requiredTotalMonths - total);
  const gapLocal = Math.max(0, requiredLocalMonths - local);
  const gap = Math.max(gapTotal, gapLocal);
  const blocker = gapTotal === 0 && gapLocal === 0 ? 'none' : gapTotal >= gapLocal ? 'total' : 'local';

  return {
    valid: true,
    supported: !earlyRetire,
    region,
    gender,
    requiredTotalYears: totalParam.value,
    requiredLocalYears: localParam.value,
    requiredTotalMonths,
    requiredLocalMonths,
    total,
    local,
    gapTotal,
    gapLocal,
    gap,
    gapSplit: splitMonths(gap),
    blocker,
    satisfied: gap === 0,
    /* 补缴方式：厦门为一次性补足，与养老保险「不得事后追补」是两套规则 */
    shortfallHandling: paramValue({ region, policyType: 'medical_insurance', name: 'shortfall.handling' }),
    sources: [totalParam, localParam],
  };
}

/** 该地区医保参数是否齐备，用于地区选择器 */
export function medicalReady(region) {
  const names = ['retire_min_years.total_male', 'retire_min_years.total_female', 'retire_min_years.local_actual'];
  return names.every((n) => paramValue({ region, policyType: 'medical_insurance', name: n, asOf: POLICY_AS_OF }) !== null);
}

/** 某退休年份的最低缴费年限（年），供页面表格 */
export function minYearsAt(retireYear) {
  return minYearsFor(retireYear);
}

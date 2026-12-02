/**
 * 社保与退休计算器注册表
 *
 * 与 src/data/finance.js 同一套约定：
 *   slug / icon / order / status / related
 *   status 为 planned 的条目不生成页面、不进 sitemap、栏目页显示为禁用卡片。
 *
 * 另外两个字段是这个模块特有的：
 *   regions  该计算器有参数支撑的地区；为空表示全国通用（如退休年龄）
 *   needs    依赖的政策类型，构建时用来确认参数齐备
 */

export const SS_CALCULATORS = [
  {
    slug: 'retirement-age',
    icon: 'calendar-clock',
    order: 1,
    status: 'live',
    regions: [], // 全国统一，无地区差异
    needs: ['retirement_age'],
    related: ['contribution-years', 'contribution-gap'],
  },
  {
    slug: 'contribution-years',
    icon: 'hourglass',
    order: 2,
    status: 'live',
    regions: [],
    needs: ['pension'],
    related: ['retirement-age', 'contribution-gap'],
  },
  {
    slug: 'contribution-gap',
    icon: 'badge-check',
    order: 3,
    status: 'live',
    regions: [],
    needs: ['pension'],
    related: ['contribution-years', 'retirement-age'],
  },
  {
    slug: 'medical-insurance',
    icon: 'stethoscope',
    order: 4,
    status: 'live',
    regions: ['CN-FJ-XM'], // 只有核实过法规原文的地区才开放计算
    needs: ['medical_insurance'],
    related: ['retirement-age', 'contribution-years'],
  },
];

export const liveCalculators = SS_CALCULATORS
  .filter((c) => c.status === 'live')
  .sort((a, b) => a.order - b.order);

export const plannedCalculators = SS_CALCULATORS.filter((c) => c.status === 'planned');

export const calculatorBySlug = Object.fromEntries(SS_CALCULATORS.map((c) => [c.slug, c]));

/** 相关推荐：显式配置优先，其次按 order 补足，永远排除自己 */
export function relatedCalculators(slug, limit = 2) {
  const self = calculatorBySlug[slug];
  const pool = liveCalculators.filter((c) => c.slug !== slug);
  const picked = [];
  for (const s of self?.related || []) {
    const item = pool.find((c) => c.slug === s && !picked.includes(c));
    if (item) picked.push(item);
  }
  for (const c of pool) {
    if (picked.length >= limit) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked.slice(0, limit);
}

/** 办事指南：不做独立子页，一个页面承载三章。
 *  三篇各 600 字的独立页不如一篇 1800 字、章节清晰的整合页——
 *  前者容易被判定为薄内容，后者对「退休怎么办」这类查询更实用。 */
export const GUIDES = [
  { id: 'retire-process', icon: 'badge-check' },
  { id: 'medical-transfer', icon: 'stethoscope' },
  { id: 'flexible-employment', icon: 'user-round' },
];

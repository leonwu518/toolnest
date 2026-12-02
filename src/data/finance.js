/**
 * 财务计算器注册表
 *
 * 和 tools.js 一样，这里是唯一真相源：加一条 live 条目，
 * 页面、栏目卡片、sitemap、相关推荐会自动跟上，不需要动模板。
 *
 * 字段：
 *   slug      路由段，最终地址是 /finance/<slug>/ 与 /zh/finance/<slug>/
 *   icon      icons.json 里的图标名（gen-icons.mjs 里有登记）
 *   order     栏目页排序
 *   status    live = 已发布；planned = 只登记不生成页面
 *   related   详情页底部「其他计算器」的推荐顺序，留空则按 order 取
 *   tags      栏目页上的小标签，用于说明这个计算器能算什么
 *
 * 第二批的 pension / savings 只在这里占位，不会被构建读取——
 * 财务类页面一旦上线就会被收录，宁可缺也不发半成品。
 */

export const FINANCE_CALCULATORS = [
  {
    slug: 'mortgage-calculator',
    icon: 'house',
    order: 1,
    status: 'live',
    related: ['compound-interest-calculator', 'bank-interest-calculator'],
  },
  {
    slug: 'bank-interest-calculator',
    icon: 'landmark',
    order: 2,
    status: 'live',
    related: ['compound-interest-calculator', 'mortgage-calculator'],
  },
  {
    slug: 'compound-interest-calculator',
    icon: 'chart-line',
    order: 3,
    status: 'live',
    related: ['bank-interest-calculator', 'mortgage-calculator'],
  },

  /* ---- 第二批：已登记，未发布 ---- */
  {
    slug: 'pension-calculator',
    icon: 'landmark',
    order: 4,
    status: 'planned',
    /* 政策参数按地区公布、按年调整，没有核实完的省级计发基数不能上线 */
    note: '等待人社部门计发基数与过渡性养老金规则核实',
  },
  {
    slug: 'early-repayment-calculator',
    icon: 'receipt-text',
    order: 5,
    status: 'planned',
    /* 功能已并入房贷计算器，独立页的价值在于更细的现金流视图 */
    note: '核心能力已在房贷计算器中提供，独立页待定',
  },
  {
    slug: 'savings-calculator',
    icon: 'piggy-bank',
    order: 6,
    status: 'planned',
    note: '与银行利息计算器能力重叠，需先明确差异',
  },
];

/** 已发布的计算器，按 order 排序 */
export const liveCalculators = FINANCE_CALCULATORS
  .filter((c) => c.status === 'live')
  .sort((a, b) => a.order - b.order);

/** planned 条目只用于文档与校验，不参与渲染 */
export const plannedCalculators = FINANCE_CALCULATORS.filter((c) => c.status === 'planned');

export const calculatorBySlug = Object.fromEntries(FINANCE_CALCULATORS.map((c) => [c.slug, c]));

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

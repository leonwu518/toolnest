import { isEnabled } from '../config/features.js';
import { tools } from './tools.js';
import { activeCategories } from './categories.js';

/**
 * 导航注册表
 *
 * 只描述"模块长什么样"，不描述"模块有没有内容"。
 * 实际显示哪些，由 src/config/features.js 决定——这里不写任何 if。
 *
 * 字段说明：
 *   id        与 features.js 的键一致
 *   path      语言前缀之后的路由段，例如 tools → /tools/ 与 /zh/tools/
 *   labelKey  对应 i18n 字典里的 dict.nav[labelKey]，启用模块时记得补文案
 *   activeKey Header 高亮用的标记，由页面包装器通过 active prop 传入
 *   primary   true = 桌面顶栏；false = 收进「更多」菜单（移动端一律全列）
 *   group     非空时不再作为平铺链接出现，而是收起进同名分组的下拉
 *   order     显示顺序
 */
export const MODULES = [
  /* 2026-12-06 导航改版：顶栏收敛为 Tools / AI & Software / Learn / Games / My Links。
   * 财务计算器与社保退休不再各占一个一级入口，统一收进 Tools 下拉的
   * 「Finance Calculators」分组；Learn 下拉承载教育、编程、知识、家庭四条线。 */
  { id: 'tools',     path: 'tools',     labelKey: 'allTools',  activeKey: 'allTools',  primary: true,  order: 1, group: 'tools' },
  { id: 'software',  path: 'software',  labelKey: 'software',  activeKey: 'software',  primary: true,  order: 2 },
  /* 财务与社保的页面与 URL 全部保留（已被收录，不做 301），只是改为分组承载 */
  { id: 'finance',   path: 'finance',   labelKey: 'finance',   activeKey: 'finance',   primary: true,  order: 3, group: 'tools' },
  { id: 'socialSecurity', path: 'social-security', labelKey: 'socialSecurity', activeKey: 'socialSecurity', primary: true, order: 4, group: 'tools' },
  { id: 'learn',     path: 'learn',     labelKey: 'learn',     activeKey: 'learn',     primary: true,  order: 5, group: 'learn' },
  /* Coding & Computer Science：编程教育归 Education，不单独占一级入口 */
  { id: 'coding',    path: 'learn/education/coding', labelKey: 'coding', activeKey: 'coding', primary: true, order: 5.5, group: 'learn' },
  { id: 'games',     path: 'games',     labelKey: 'games',     activeKey: 'games',     primary: true,  order: 6 },
  { id: 'myLinks',   path: 'my-links',  labelKey: 'myLinks',  activeKey: 'myLinks',  primary: true,  order: 7 },
  /* ---- 未启用的规划模块：order 顺延，启用时按此顺序落位 ---- */
  { id: 'music',     path: 'music',     labelKey: 'music',     activeKey: 'music',     primary: false, order: 8 },
  { id: 'resources', path: 'resources', labelKey: 'resources', activeKey: 'resources', primary: false, order: 9 },
  { id: 'learning',  path: 'learning',  labelKey: 'learning',  activeKey: 'learning',  primary: false, order: 10 },
  { id: 'minnan',    path: 'minnan',    labelKey: 'minnan',    activeKey: 'minnan',    primary: false, order: 11 },
  /* 网站导航：2026-12-04 纳入长期规划，features.directory 仍为 false。
   * 先放在「更多」位是刻意选择——启用后若数据规模不够，不必占用顶栏位置。 */
  { id: 'directory', path: 'directory', labelKey: 'directory', activeKey: 'directory', primary: false, order: 12 },
  { id: 'knowledge', path: 'knowledge', labelKey: 'learnKnowledge', activeKey: 'knowledge', primary: false, order: 13 },
  { id: 'family',    path: 'family',    labelKey: 'learnFamily',    activeKey: 'family',    primary: false, order: 14 },
];

/**
 * 工具分类分组：直接由 tools.js + categories.js 派生
 *
 * 「全部工具」下拉里的分类列表不手写——新增一个工具只要在 tools.js 加一条，
 * 导航自动多出这一项，不会出现「页面上有、菜单里没有」的脱节。
 * 每个分组的标题本身是分类页 /category/<id>/ 的入口。
 */
const categoryGroups = activeCategories.map((c) => ({
  id: c.id,
  catId: c.id,
  path: `category/${c.id}`,
  items: tools
    .filter((t) => t.category === c.id)
    .map((t) => ({ slug: t.slug, path: `tools/${t.slug}` })),
}));

const groupById = Object.fromEntries(categoryGroups.map((g) => [g.id, g]));

/**
 * 财务计算器分组：/finance/ 与 /social-security/ 两个栏目
 *
 * 这两个栏目本质都是计算器，所以不另开一个「计算器」二级菜单，
 * 而是和通用计算器排在同一列——顶栏里不会同时出现两个「计算器」入口。
 * 只放能真正打开的页面：养老金参数没核实完，登记为 soon。
 */
const financeGroup = {
  id: 'finance',
  labelKey: 'financeCalculators',
  path: 'finance',
  items: [
    { id: 'mortgage', labelKey: 'calcMortgage', path: 'finance/mortgage-calculator' },
    { id: 'bankInterest', labelKey: 'calcBankInterest', path: 'finance/bank-interest-calculator' },
    { id: 'savings', labelKey: 'calcSavings', path: 'finance/compound-interest-calculator' },
    /* 养老金计算器：政策参数未核实，登记为 planned，这里只显示「即将上线」 */
    { id: 'pension', labelKey: 'calcPension', soon: true },
    { id: 'socialSecurity', labelKey: 'calcSocialSecurity', path: 'social-security' },
    { id: 'retirement', labelKey: 'calcRetirement', path: 'social-security/retirement-age' },
    { id: 'medicalInsurance', labelKey: 'calcMedicalInsurance', path: 'social-security/medical-insurance' },
  ],
};

/**
 * Tools 一级导航分组（mega 三列）
 *
 * 列内按分类分组、组内列出该分类下的全部工具，共 28 个工具 + 7 个财务/社保计算器，
 * 覆盖 /tools/ 页上能看到的每一个卡片。
 * 分列依据是分类的 order：阅读/图像/文件一列，计算器类一列，写作/开发/效率/外贸一列。
 */
export const TOOLS_NAV = {
  id: 'tools',
  labelKey: 'allTools',
  path: 'tools',
  /* 分类页与工具详情页的 active 传的是分类 id，这里一并纳入，选中态才不会丢 */
  activeKeys: ['allTools', 'finance', 'socialSecurity', ...activeCategories.map((c) => c.id)],
  order: 1,
  columns: [
    { id: 'col-read', groups: [groupById.text, groupById.image, groupById.files] },
    { id: 'col-calc', groups: [groupById.calculators, financeGroup] },
    { id: 'col-work', groups: [groupById.writing, groupById.developer, groupById.productivity, groupById.business] },
  ],
};

/**
 * Learn 一级导航分组
 *
 * 三个二级内容中心：Education / Knowledge Hub / Family & Parenting。
 * Coding & Computer Science 属于 Education，因此缩进显示在教育中心下面，
 * 不再重复出现在一级导航里。
 */
export const LEARN_NAV = {
  id: 'learn',
  labelKey: 'learn',
  path: 'learn',
  /* 命中任一 activeKey 时「Learn」整体高亮 */
  activeKeys: ['learn', 'education', 'coding', 'knowledge', 'family'],
  order: 5,
  items: [
    /* 同样不重复列总入口：顶栏「Learn」按钮即 /learn/ */
    { id: 'education', labelKey: 'learnEducation', path: 'learn/education' },
    { id: 'coding', labelKey: 'learnCoding', path: 'learn/education/coding', sub: true },
    { id: 'knowledge', labelKey: 'learnKnowledge', path: 'learn/knowledge' },
    { id: 'family', labelKey: 'learnFamily', path: 'learn/family' },
  ],
};

/** 已启用的模块，按 order 排序 */
export const enabledModules = MODULES
  .filter((m) => isEnabled(m.id))
  .sort((a, b) => a.order - b.order);

/** 桌面顶栏显示的模块 */
export const primaryNav = enabledModules.filter((m) => m.primary);

/** 「更多」菜单里的模块 */
export const moreNav = enabledModules.filter((m) => !m.primary);

/* 分组只有在至少有一个成员模块启用时才出现：
 * 财务模块整体下线时，Tools 下拉里不会留下空的分组标题。 */
const GROUPS = [
  { group: TOOLS_NAV, member: 'tools' },
  { group: LEARN_NAV, member: 'learn' },
];

/**
 * 顶栏渲染序列：普通链接与分组按 order 混排。
 * 带 group 标记的模块不再作为平铺链接出现，而是收起进对应分组的下拉里。
 */
export const topNav = [
  ...primaryNav
    .filter((m) => !m.group)
    .map((m) => ({ type: 'link', order: m.order, item: m })),
  ...GROUPS
    .filter(({ group }) => primaryNav.some((m) => m.group === group.id))
    .map(({ group }) => ({ type: 'group', order: group.order, group })),
].sort((a, b) => a.order - b.order);

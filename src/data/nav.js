import { isEnabled } from '../config/features.js';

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
 *   order     显示顺序
 */
export const MODULES = [
  { id: 'tools',     path: 'tools',     labelKey: 'allTools',  activeKey: 'allTools',  primary: true,  order: 1 },
  /* 有内容的三条线排在前面：工具 → 软件 → 财务。
   * 其余模块仍未开发，order 顺延但保持 primary 标记不变，启用时按此顺序落位。 */
  { id: 'software',  path: 'software',  labelKey: 'software',  activeKey: 'software',  primary: true,  order: 2 },
  { id: 'finance',   path: 'finance',   labelKey: 'finance',   activeKey: 'finance',   primary: true,  order: 3 },
  { id: 'socialSecurity', path: 'social-security', labelKey: 'socialSecurity', activeKey: 'socialSecurity', primary: true, order: 4 },
  { id: 'knowledge', path: 'knowledge', labelKey: 'knowledge', activeKey: 'knowledge', primary: true,  order: 5 },
  { id: 'family',    path: 'family',    labelKey: 'family',    activeKey: 'family',    primary: true,  order: 6 },
  { id: 'games',     path: 'games',     labelKey: 'games',     activeKey: 'games',     primary: true,  order: 7 },
  { id: 'music',     path: 'music',     labelKey: 'music',     activeKey: 'music',     primary: true,  order: 8 },
  { id: 'resources', path: 'resources', labelKey: 'resources', activeKey: 'resources', primary: false, order: 9 },
  { id: 'learning',  path: 'learning',  labelKey: 'learning',  activeKey: 'learning',  primary: false, order: 10 },
  { id: 'minnan',    path: 'minnan',    labelKey: 'minnan',    activeKey: 'minnan',    primary: false, order: 11 },
  /* 网站导航：2026-12-04 纳入长期规划，features.directory 仍为 false。
   * 先放在「更多」位是刻意选择——启用后若数据规模不够，不必占用顶栏位置。 */
  { id: 'directory', path: 'directory', labelKey: 'directory', activeKey: 'directory', primary: false, order: 12 },
  /* My Links 是个人管理工具，放「更多」位而非公开顶栏。 */
  { id: 'myLinks', path: 'my-links', labelKey: 'myLinks', activeKey: 'myLinks', primary: false, order: 13 },
  /* Coding & Computer Science 编程教育栏目：阶段一只有栏目首页，先放「更多」位。 */
  { id: 'coding', path: 'learn/education/coding', labelKey: 'coding', activeKey: 'coding', primary: false, order: 14 },
];

/** 已启用的模块，按 order 排序 */
export const enabledModules = MODULES
  .filter((m) => isEnabled(m.id))
  .sort((a, b) => a.order - b.order);

/** 桌面顶栏显示的模块 */
export const primaryNav = enabledModules.filter((m) => m.primary);

/** 「更多」菜单里的模块 */
export const moreNav = enabledModules.filter((m) => !m.primary);

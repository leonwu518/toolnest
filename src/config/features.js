/**
 * 模块开关（唯一真相源）
 *
 * 规则：
 * 1. 只有值为 true 的模块才会出现在导航、页脚、首页和 sitemap 中。
 * 2. 值为 false 的模块：不生成页面、不建目录、不进 sitemap、不做结构化数据声明。
 * 3. 模块没有在这里登记时，一律按 false 处理（默认隐藏，避免误上线）。
 * 4. 启用某个模块前，必须先完成：需求确认 → 页面设计 → 功能开发 → 本地测试
 *    → SEO 检查 → 上线验收。步骤见项目根目录《模块接入规范.md》。
 *
 * 不要为了让导航看起来"完整"而把某个开关改成 true——开关和页面必须同时存在。
 */
export const features = {
  tools: true,
  finance: true,    // 财务计算器（2026-12-02，3 个计算器；养老金等第二批未发布）
  software: true,   // 免费软件目录（2026-12-02 上线，8 款软件）
  socialSecurity: true, // 社保与退休（2026-12-02 上线，4 个计算器 + 办事指南；参数仅核实到厦门）

  games: true,      // 棋类游戏（2026-12-03 上线，阶段一：中国象棋本地双人；不计入工具数）

  /* Coding & Computer Science：编程教育栏目（2026-12-05 阶段一，仅栏目首页）。
   * 路径 /learn/education/coding/，与规划的 learning 模块分开，互不占用。 */
  coding: true,

  /* Learn：学习与成长板块（2026-12-06）。
   * 承载 /learn/ 总入口与 /learn/education/、/learn/knowledge/、/learn/family/ 三个中心。
   * 三个中心页面都写有实质内容（方向说明 + 规划边界），因此可以正常收录；
   * 尚未开放的学科分类只做成卡片，不生成页面。 */
  learn: true,

  /* My Links：个人网址收藏与管理工具（2026-12-04 上线，阶段二至八）。
   * 收藏数据只存浏览器 IndexedDB，不写入任何静态文件；
   * 与公开导航模块（directory / education）严格分离。 */
  myLinks: true,

  // ---- 规划中：未开发，保持 false ----
  /* 网站导航 Directory：2026-12-04 纳入长期规划。
   * 数据规范已落地在 src/data/directory/，页面目录 Phase 1 才建，
   * 届时本开关与 src/pages/directory/ 必须同步启用。 */
  directory: false,
  knowledge: false,
  family: false,
  resources: false,
  music: false,
  learning: false,
  minnan: false,
};

/** 判断模块是否启用；未登记的模块返回 false */
export const isEnabled = (id) => features[id] === true;

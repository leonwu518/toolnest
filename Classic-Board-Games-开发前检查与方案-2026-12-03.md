# Classic Board Games 板块 · 开发前检查与实施方案

**日期**：2026-12-03
**范围**：全项目只读检查 + 方案设计
**状态**：方案待确认；本阶段未修改任何现有文件

---

## A. 现有项目结构分析

### A1. 技术栈与构建

| 项 | 现状 |
|---|---|
| 框架 | Astro 5，`output: 'static'`，`trailingSlash: 'always'`，`build.format: 'directory'` |
| 语言路由 | `i18n.locales=['en','zh']`，`defaultLocale='en'`，`prefixDefaultLocale:false` → 英文走根路径、中文走 `/zh/` |
| 部署 | Cloudflare Pages Git 集成，push `main` 自动构建；构建命令 `npm run build`，产物 `dist/` |
| 可选 CI | `.github/workflows/deploy.yml`（未配 Cloudflare Secrets 时跳过部署，仅做构建验证） |
| 依赖 | astro / jszip / pdf-lib / qrcode / xlsx；dev 依赖 lucide-static、puppeteer-core |

### A2. 目录与分层（约定非常清晰，必须沿用）

| 层 | 路径 | 作用 |
|---|---|---|
| 路由薄包装 | `src/pages/**/*.astro` | 只声明语言与 getStaticPaths，例如 `src/pages/social-security/[slug].astro` |
| 共享模板 | `src/templates/*.astro` | 真正的页面外壳：`MainLayout` + Breadcrumb + JSON-LD + 相关推荐 |
| 业务 UI | `src/tools/<category>/`、`src/finance/`、`src/social-security/` | 各栏目自己的组件 |
| 纯逻辑 | `src/scripts/tools/`、`src/scripts/finance/`、`src/scripts/logic/` | 可被 node:test 直接单测的模块 |
| 数据注册 | `src/data/*.js`、`src/data/social-security/` | 模块条目与元数据 |
| 文案 | `src/i18n/*.js` | `en.js` / `zh.js` 为主字典，各模块另有 `*-en.js` / `*-zh.js` |
| 样式 | `src/styles/global.css` + 模块 css | 设计令牌在 `:root`，模块 css 靠 `@import` 复用 |

**模板模式**：路由页 → 模板 → `MainLayout`（提供 canonical/hreflang/OG/Twitter/WebSite JSON-LD/GA4/GSC/全站工具搜索索引）→ 配置 `active` 高亮导航。

### A3. Games 是否存在：不存在

- 全仓库 `find -iname '*game*'` 无任何结果；无 `src/pages/games/`、无文案、无数据表、无样式。
- `src/config/features.js`：`games: false`（规划中）。
- `src/data/nav.js`：已预留 `{ id: 'games', path: 'games', labelKey: 'games', activeKey: 'games', primary: true, order: 7 }`。
- **但** `src/i18n/en.js` 与 `zh.js` 的 `nav` 对象里**没有 `games` 键** —— 直接打开开关会被 `check-project.mjs` 判失败（"缺少导航文案 nav.games"）。
- 结论：导航注册表已预留、文案与页面未落地，属于"半预留"状态。

### A4. 导航与页脚

- `Header.astro` 用 `primaryNav` 渲染顶栏，`active === m.activeKey` 高亮。
- `Footer.astro` 的"产品"列遍历 `primaryNav.filter(m => m.id !== 'tools')`。
- 两者都由 `features.js` 驱动：开关为 true 且有 nav 文案时，Games 自动出现在顶栏与页脚，**无需手改 Header/Footer**。

### A5. 设计系统与响应式

- 令牌：`--blue / --bg / --text / --border / --radius / --shadow` 等，含完整 `html[data-theme="dark"]` 深色覆盖。
- 按钮：`.btn / .btn-primary / .btn-outline / .btn-ghost / .btn-sm / .btn-lg / .btn-icon / .btn-row`。
- 容器：`.container`（1200px）、`.container-wide`（1440px）；卡片 `.card / .card-pad`。
- 断点：1020 / 900 / 820 / 760 / 640 / 560 / 520 / 390px 等，移动优先。
- 模块 CSS 惯例：新建 `games.css`，`@import './global.css'` 不需要（MainLayout 已加载），复用变量与按钮类，只写棋盘与游戏特有样式。

### A6. 语言切换与 SEO

- `LanguageSwitch.astro` 用 `astro:i18n` 的 `getRelativeLocaleUrl`，依据页面传入的 `path` 生成同页中英互链。
- `MainLayout` 已统一输出：canonical（自指）、hreflang（en/zh-CN/x-default）、OG/Twitter、WebSite JSON-LD、robots、GA4、GSC 验证标签。
- 页面级需要自己补：`BreadcrumbList`、`WebApplication`/`VideoGame`、`FAQPage` 结构化数据（参考 `SocialSecurityPage.astro`）。
- `sitemap.xml.js`：**逐模块手写**，新栏目必须在循环里加一段，否则不进 sitemap。
- `robots.txt.js`：Allow 全部 + 指向 `/sitemap.xml`，无需改。

### A7. 校验脚本（新增栏目的硬性联动点）

| 脚本 | 对 games 的影响 |
|---|---|
| `check-project.mjs` | 遍历 `MODULES`：开关为 true 时强制要求 `src/pages/games/` 与 `src/pages/zh/games/` 存在；禁用时反而禁止这些目录存在。还会校验 `nav.games` 文案。 |
| `verify-build.mjs` | `expectedUrls` 是硬公式，未加 games 页数会导致 sitemap 数量校验失败；`required` 产物列表也需加 games 路径。 |
| `smoke-test.mjs` | puppeteer 浏览器冒烟，需补游戏页导航与交互用例。 |

### A8. Cloudflare Pages 限制（阶段 2 关键）

官方限制：免费版 20,000 文件、**单文件最大 25 MiB**、构建超时 20 分钟、每月 500 次构建。

---

## B. 推荐新增文件清单

### B1. 第一阶段（Chinese Chess 双人模式）新增

| 文件 | 作用 |
|---|---|
| `src/data/games.js` | 游戏注册表（slug/order/status/path）。首版仅 `chinese-chess: live`；go/gomoku/chess 标 `planned`（不生成页面、不进 sitemap） |
| `src/pages/games/index.astro` | 英文板块首页（导航目标） |
| `src/pages/zh/games/index.astro` | 中文板块首页 |
| `src/pages/games/[slug].astro` | 英文游戏详情路由（getStaticPaths 取 live 条目） |
| `src/pages/zh/games/[slug].astro` | 中文游戏详情路由 |
| `src/templates/BoardGamesIndex.astro` | 板块首页共享模板 |
| `src/templates/BoardGamePage.astro` | 游戏页共享外壳（MainLayout + 面包屑 + JSON-LD + 规则/教学/FAQ 区块） |
| `src/games/chinese-chess.astro` | 棋盘 SVG + 棋子 + 控制面板 UI |
| `src/scripts/games/xiangqi/rules.js` | **纯函数规则层**：走法生成、合法性、将军/将死/困毙、照面、蹩马腿、塞象眼、炮架 |
| `src/scripts/games/xiangqi/notation.js` | 局面序列化与棋谱记法（中文记法 + ICCS 坐标） |
| `src/scripts/games/xiangqi/game.js` | 状态机：回合、悔棋栈、重开、交换先手、胜负状态 |
| `src/scripts/games/xiangqi/ui.js` | DOM 绑定、SVG 渲染、pointer 事件、复制局面 |
| `src/styles/games.css` | 板块共用布局/配色/按钮/响应式 + 棋盘样式 |
| `src/i18n/games-en.js` | 英文文案（name/desc/seo/howto/faq/ui/rules） |
| `src/i18n/games-zh.js` | 中文文案（同结构对齐） |
| `tests/xiangqi-rules.test.js` | 规则单元测试（node:test） |
| `scripts/games-smoke.mjs` | 游戏页浏览器冒烟（puppeteer） |

### B2. 需要修改的现有文件（仅追加，不删不重构）

| 文件 | 追加内容 |
|---|---|
| `src/config/features.js` | `games: true`（确认后） |
| `src/i18n/en.js` / `zh.js` | `nav.games` 文案 + 板块文案合并 |
| `src/i18n/index.js` | 新增 `getGameI18n()`；`MainLayout` 的 clientUI flatten 分组列表加 `games` |
| `src/lib/site.js` | 新增 `gamesUrl(lang)` / `gameUrl(lang, slug)`；**不动** `toolCount` |
| `src/pages/sitemap.xml.js` | 循环中加 games 段落（开关关闭时整段不输出） |
| `scripts/verify-build.mjs` | required 产物 + sitemap 公式 + URL/SEO 检查加 games |
| `scripts/check-project.mjs` | games 模块目录/文案/组件校验 |
| `scripts/smoke-test.mjs` | 补 games 导航与交互用例 |

> 明确**不改**：`src/tools/**`、`src/data/tools.js`、Finance/Social Security/Software 任何文件、`global.css`、`Header.astro`、`Footer.astro`、`_redirects`。

---

## C. 页面路由设计

| 路由 | 语言 | 阶段 | 说明 |
|---|---|---|---|
| `/games/` | en | 1 | **板块首页**，nav.js `path='games'` 的导航目标，必须存在否则顶栏 404 |
| `/zh/games/` | zh | 1 | 中文板块首页 |
| `/games/chinese-chess/` | en | 1 | 中国象棋（双人模式） |
| `/zh/games/chinese-chess/` | zh | 1 | 中文中国象棋 |
| `/games/board-games/` | en | 1 | "经典棋类总览"独立内容页（介绍各棋种/规则对比），与 `/games/` 内容不重复 |
| `/games/go/`、`/gomoku/`、`/chess/` | en | 2/3 | `planned`，暂不生成页面、不进 sitemap、不建链接 |

**待确认点**：你给的建议路由里没有 `/games/`，但导航注册表指向它。推荐保留 `/games/` 作为导航落地页，`board-games` 做独立总览内容页；如你更希望 `board-games` 就是首页，则需要把 `nav.js` 的 path 改为 `games/board-games`（属于修改现有文件，确认后再动）。

---

## D. 技术实现方案（以 Chinese Chess 阶段一为核心）

### D1. 棋盘与棋子：SVG（推荐）而非 Canvas

- SVG 9 路 × 10 行交点 + 楚河汉界；棋子为圆 + 汉字 `<text>`。
- 理由：矢量清晰、命中检测可直接绑定 DOM `data-*`，CSS 变量天然适配深浅色，无需图片资源；Canvas 需自己做命中与高 DPI，无障碍也差。
- 棋盘绘制为静态 SVG 结构，棋子层用 `<g>` 按坐标定位，重绘成本低（90 交点 + 32 子）。

### D2. 规则层（纯函数，先写规则再接 UI）

坐标 `x:0-8`、`y:0-9`，红方在下（y 大）、黑方在上。局面 = 90 格数组 + 当前方。

| 棋子 | 关键规则 |
|---|---|
| 车 | 直线滑行，遇子停，可吃对方子 |
| 马 | 日字；**蹩马腿**：正交相邻点有子则不可走 |
| 相/象 | 田字；**塞象眼**：田字中心有子则不可走；不过河（红相 y≥5，黑象 y≤4） |
| 士/仕 | 九宫内斜走一步 |
| 将/帅 | 九宫内直走一步；**将帅照面**：同列且中间无子 → 该走法非法 |
| 炮 | 不吃子时同车；**吃子需恰好一个炮架**（中间恰有一子） |
| 兵/卒 | 过河前只能向前一步；过河后可前/左/右，永不后退 |

- `generateMoves()` 生成伪合法走法，`isLegal()` 过滤"走后己方被将军"与"照面"。
- **将军**：对方将/帅位于我方任一伪合法走法可达点。
- **将死**：被将军且无合法走法；**困毙**：未被将军但无合法走法（中国象棋困毙判负）。
- 全部逻辑放 `src/scripts/games/xiangqi/rules.js`，不 import 任何浏览器 API，便于单测。

### D3. 状态机与交互

- 状态：局面、回合、历史栈、状态（ongoing/check/checkmate/stalemate）、先手方。
- 操作：悔棋（撤销最近一步）、重新开始、交换先手（重开并换先）、复制局面。
- 交互：`pointerdown/pointerup` 统一触控与鼠标；点己方子选中 → 高亮合法落点 → 点落点走子；点其他己方子改选；点空白取消。`touch-action: manipulation` 防双击缩放。
- 结束：横幅显示"红方胜/黑方胜"及原因（将死/困毙）与重开按钮。

### D4. 棋谱与局面复制

- 棋谱：中文记法（炮二平五）+ 英文页 ICCS 坐标（`h2e2`）；每步记录。
- 复制局面：导出局面串到剪贴板（`navigator.clipboard`，本站 HTTPS 可用）。

### D5. SEO

- Title：`Play Chinese Chess Online Free - Xiangqi | ToolWild`
- Description：`Play Chinese Chess online for free. Enjoy classic Xiangqi with a friend or challenge AI. Learn the rules and improve your strategy.`
- 内容：规则说明、棋子走法表、5–8 条 FAQ、新手教学 4 步。
- 结构化数据：`WebApplication` + `BreadcrumbList` + `FAQPage`；canonical/hreflang 交给 `MainLayout`；sitemap 加条目。

### D6. 测试策略（阶段一不可跳过）

1. **单元测试** `tests/xiangqi-rules.test.js`：每种棋子走法与边界、蹩马腿、塞象眼、炮架（0/1/2 子三种）、将帅照面、九宫限制、兵过河、将军、将死、困毙、悔棋/重开/交换先手。目标 ≥ 60 项。
2. **浏览器冒烟** `scripts/games-smoke.mjs`：初始 32 子、选子/落子、非法走法被拒、将军提示、将死结束、悔棋恢复、交换先手、390px 无横向溢出、无 JS 运行时错误。
3. **构建校验**：`build` → `test` → `verify` → `check:project` → `smoke` 全绿后才部署。

### D7. 阶段二 AI（仅设计，不在本次实施）

- 引擎：Pikafish WASM（UCI 协议）跑在 Web Worker，主线程只管 UI；难度用搜索深度/时限分 Easy/Medium/Hard；允许选边。
- 严禁随机走子冒充 AI。

---

## E. 潜在风险

| # | 风险 | 影响 | 处理 |
|---|---|---|---|
| 1 | `nav.games` 文案缺失 | 开启开关即校验失败 | 阶段一先补 en/zh 文案 |
| 2 | `/games/` 首页缺失 | 顶栏导航 404 | 必须建板块首页 |
| 3 | sitemap 数量硬编码 | `verify` 失败 | 同步更新公式与 required 列表 |
| 4 | `toolCount` 语义 | 游戏不该算进"工具数"（应保持 27） | `counts.js` 不动 |
| 5 | **CSP 未允许 WASM** | 阶段二 WASM 编译被拦 | `_headers` 的 `script-src` 加 `'wasm-unsafe-eval'`（阶段二再做） |
| 6 | **跨源隔离 COOP/COEP** | pikafish-js 要求 SharedArrayBuffer；开启 COEP 会破坏 GA4 等第三方资源（需 CORP 头） | 阶段二实测；评估 single-thread 构建或独立子域 |
| 7 | **NNUE 权重约 50 MB > 25 MiB** | 超 Cloudflare Pages 单文件上限，不能进 `dist/` | 用 R2 公共桶 + 运行时下载 + SHA-256 校验（pikafish-js 支持 `netUrl`） |
| 8 | **许可证合规** | Pikafish 引擎 GPL-3.0；pikafish-js 包装 AGPL-3.0-or-later（网络服务触发提供源码义务）；NNUE 权重声明 "No commercial use without permission" | 阶段二集成前必须完成法务审查，保留许可证与源码指路；未通过则不集成 |
| 9 | 棋规复杂度 | 将死/困毙/长将等易错 | 规则层纯函数化 + 高覆盖单测后再接 UI |
| 10 | 主题适配 | 深浅色棋盘对比度 | 全部用 CSS 变量，两套配色实测 |
| 11 | 触控与桌面 | 移动端误触/双击缩放 | pointer events + `touch-action` |

---

## F. 分阶段开发计划

| 阶段 | 内容 | 产出与验收 |
|---|---|---|
| **0（本次）** | 项目检查 + 方案确认 | 本报告；未改任何现有文件 |
| **1A 基础设施** | 数据注册、双语文案、路由、模板、样式、sitemap 与校验脚本联动 | `/games/`、`/zh/games/`、`/games/chinese-chess/` 中英页面骨架可访问 |
| **1B 规则引擎** | `rules.js` / `notation.js` / `game.js` + 单元测试 | ≥ 60 项单测全绿，覆盖全部特殊规则 |
| **1C 棋盘交互** | SVG 棋盘、选子落子、悔棋/重开/交换先手、棋谱、复制局面、结束提示 | 手动 + puppeteer 交互验证 |
| **1D SEO 与测试** | 规则说明、走法表、FAQ、教学、JSON-LD；全套构建校验 | `build/test/verify/check:project/smoke` 全绿 |
| **1E 验收部署** | 你确认后提交推送 | 线上 200、sitemap 更新、双语标签正确 |
| **2 AI** | 先法务审查 → 引擎/WASM 方案定稿 → Worker 集成 → 三档难度 + 选边 → 性能与合约测试 | 不通过许可证审查则不集成 |
| **3 扩展** | Go / Gomoku / Chess + 板块总览完善 | 复用阶段一模板与样式 |

---

## 待你确认的关键决策

1. 路由：`/games/` 作为板块首页，`/games/board-games/` 做独立总览页 —— 是否同意？
2. 阶段一范围：只做中国象棋双人模式 + 全套测试，暂不碰 AI —— 是否同意？
3. 棋盘：SVG（而非 Canvas）—— 是否同意？
4. 游戏是否计入工具总数：建议**不计入**，工具数保持 27 —— 是否同意？

**确认后我再开始写阶段一代码，期间不会修改任何现有文件。**

# Classic Board Games · 第一阶段交付报告（中国象棋双人模式）

**日期**：2026-12-03
**路线**：SVG 棋盘 + 原生 JavaScript + 纯函数规则引擎
**状态**：全套校验通过，待确认后部署

---

## 一、本阶段做了什么

按已确认方案，新建独立 Games 板块，阶段一只上线**中国象棋本地双人模式**，不含 AI。

### 新增文件

| 类别 | 文件 |
|---|---|
| 数据 | `src/data/games.js`（注册表；只 chinese-chess 为 live，go/gomoku/chess 为 planned） |
| 路由 | `src/pages/games/{index,[slug],board-games}.astro` + `src/pages/zh/games/` 三份 |
| 模板 | `src/templates/BoardGamesIndex.astro`、`BoardGamePage.astro`、`BoardGamesOverview.astro` |
| 棋盘 UI | `src/games/chinese-chess.astro` |
| 规则引擎 | `src/scripts/games/xiangqi/{rules,notation,game,ui}.js` |
| 样式 | `src/styles/games.css`（game-/chess- 前缀，复用全站设计令牌） |
| 文案 | `src/i18n/games-{en,zh}.js` |
| 测试 | `tests/xiangqi-rules.test.js`、`scripts/games-smoke.mjs` |
| 截图 | `previews/xiangqi-{desktop,played,mobile,board-detail}.png` |

### 修改的现有文件（均为追加，未删未重构）

`src/lib/site.js`（+3 个 URL 函数）、`src/config/features.js`（games: true）、`src/i18n/{en,zh}.js`、`src/i18n/index.js`（+getGameI18n）、`src/pages/sitemap.xml.js`、`scripts/verify-build.mjs`、`scripts/check-project.mjs`（模块目录检查自动覆盖）、`package.json`（+smoke:games）。

**未改**：任何 Tools / Software / Finance / Social Security 业务文件、`global.css`、`Header.astro`、`Footer.astro`、`_redirects`、`counts.js`（工具数仍为 27，游戏不计入）。

---

## 二、功能完成情况

### 2.1 规则引擎（`rules.js`，纯函数，零依赖）

| 需求 | 实现 |
|---|---|
| 标准棋盘 + 32 子 | ✅ 9×10 交点，红帅黑将各一，完整初始布阵 |
| 车、马、炮、相、仕、将帅、兵卒走法 | ✅ 全部实现 |
| 蹩马腿 | ✅ 正交相邻点有子则该方向被禁 |
| 塞象眼 | ✅ 田字中点有子则禁；相不过河 |
| 炮架 | ✅ 吃子隔恰好一个棋子；无炮架不能吃 |
| 将帅照面 | ✅ 造成照面的走法判非法；同列无子可飞将 |
| 九宫 / 过河 / 兵卒不后退 | ✅ 仕将限九宫，兵过河可横、永不退 |
| 将军 / 将死 / 困毙 | ✅ `gameStatus` 返回 ongoing/check/checkmate/stalemate |

### 2.2 对局功能（`game.js` + `ui.js`）

- 红先黑后本地双人，回合与将军状态实时显示
- 点选棋子高亮合法落点，非法走法被拒
- SVG 棋盘，桌面鼠标 / 移动端触控统一用 click 事件（`touch-action: manipulation` 防双击缩放）
- 悔棋、重新开始、交换先手
- 中文记法棋谱（炮八平五 / 马8进7 / 前车进一），右侧实时棋谱列表
- 复制棋谱、复制局面（FEN-like），clipboard API 失败时 `execCommand` 兜底
- 将军提示、将死/困毙结束横幅（显示胜方与原因）

### 2.3 SEO 与双语

- Title / Description 按需求原文逐字使用（英文页）
- 规则说明、七种棋子走法表、将军/将死/困毙术语、6 条 FAQ、4 步新手教学
- 结构化数据：`WebApplication`(GameApplication) + `HowTo` + `FAQPage` + `BreadcrumbList`
- canonical 自指、hreflang `en/zh-CN/x-default`、中英互链
- 板块首页 `/games/`、总览页 `/games/board-games/`、详情页 `/games/chinese-chess/` 及中文对应

### 2.4 隐私与依赖

- 走子/棋盘/棋谱只在浏览器内存，无 fetch / 无 localStorage / 无外发表单
- 纯原生 JS，未引入任何第三方引擎或大型依赖

---

## 三、测试结果（全绿）

```
build          138 页（132 → 138，新增中英各 3 页）
test           188/188 通过（新增象棋规则 48 项）
verify         138 页 / sitemap 138 条 / 双语 / 结构化数据 通过
check:project  27 工具 / 96 Astro 文件 / 通过
smoke          48/48 通过（全站无回归）
smoke:games    12/12 通过（选子、落子、悔棋、重开、交换先手、复制、双语、移动端）
```

视觉核对：桌面、桌面细节、走子后、390px 移动端截图均已生成，棋盘线/楚河汉界/32 子/九宫斜线渲染正确。顶栏在 1440/1280/1100px 下无溢出。

---

## 四、已知边界（阶段一不含）

| 项 | 说明 |
|---|---|
| 人机对弈 | 阶段二：Pikafish WASM + Web Worker + 三档难度 + 选边 |
| 重复局面 / 长将判定 | 未实现；终局只判将死、困毙 |
| 正式比赛规则 | 如三次重复、限时等未纳入 |
| 局面存储 | 刷新即失，不提供本地存档 |

---

## 五、下一步

1. 你验收截图与页面
2. 确认后我提交推送，触发部署（138 页），并做线上验证
3. 阶段二先做 Pikafish 许可证审查（GPL-3.0 / AGPL-3.0 / NNUE 权重条款）与体积评估（NNUE 权重约 50MB > Cloudflare Pages 25MiB 单文件上限，需 R2 + 运行时下载），通过后再开发 AI

**本阶段未做任何部署动作，等你确认。**

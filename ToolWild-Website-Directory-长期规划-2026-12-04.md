# ToolWild Website Directory 长期规划

> 版本：v1.0（正式立项）
> 日期：2026-12-04
> 状态：**规划中**，`features.directory = false`，线上不可见
> 对应模块：`src/data/nav.js` 中的 `directory`（order 12，primary false）

---

## 0. 本次立项结论

Website Directory 正式进入 ToolWild 的长期规划体系。本次完成三件事：

1. **确立产品定位与信息架构**——中英文定位、八大分类、五组专题合集、架构图。
2. **落地数据规范**——`sites.json` / `categories.json` / `collections.json` 三份种子数据与字段约定，15 个站点按需求点名清单录入。
3. **登记为规划中模块**——`features.directory = false`，导航项与中英文案就位，但**不建页面目录、不进 sitemap、不改线上可见内容**。

明确不做：本次不实现任何页面、路由、搜索 UI 或外链落地页。按项目《模块接入规范》，页面目录必须与开关同一批启用；在开关为 false 时建立 `src/pages/directory/` 会被 `check-project` 判定为「未启用却存在页面目录」。

---

## 1. 产品定位

| 语言 | 定位 |
|---|---|
| English | **Discover Useful Websites, Tools and Learning Resources.** |
| 中文 | **发现优质网站、实用工具和学习资源。** |

### 1.1 与现有模块的关系

ToolWild 现有栏目解决的是「**在这里把事做完**」：工具、软件、财务计算器、社保、游戏。Directory 解决的是「**去哪里找好东西**」——它是**站外资源的策展与导航**，不是把别人的功能搬进来。

| 模块 | 回答的问题 | 内容形态 |
|---|---|---|
| Tools / Software | 我现在要用什么工具？ | 站内可用的功能 |
| Finance / Social Security | 帮我算一笔账 | 站内计算与指南 |
| Games | 我想玩一局 | 站内可玩的游戏 |
| **Directory** | **有哪些值得去的网站？** | **站外链接 + 编辑策展 + 筛选** |

这条边界决定了一条硬规则：**Directory 不放 iframe 套壳、不复制第三方界面、不镜像别人的内容**。每条记录只有一个外链、一段编辑撰写的简介、一组结构化标签。

### 1.2 目标用户

- **家长与教师**：按年龄、语言、主题找到可用的学习资源（当前种子数据主要服务这一群体）。
- **开发者与设计师**：快速定位文档、框架、素材与工具站点。
- **普通用户**：按场景发现免费、可信、无需注册的网站。

### 1.3 不做什么

- 不做论坛、用户投稿、评论区（一期）。
- 不做外链抓取正文、不缓存第三方页面内容。
- 不做付费推荐位排序；排序规则公开、可解释。
- 不收录无法验证归属、授权不明或含违规内容的站点。

---

## 2. 信息架构

### 2.1 导航架构图

架构图对应的产品结构（本次交付的结构化版本）：

```
                    ToolWild Directory
              热门网站与实用资源导航
                          ↓
        ┌─────────────────┴─────────────────┐
        │  Education        │  AI & Tools    │
        │  教育学习          │  AI 与工具      │
        ├─────────────────┼─────────────────┤
        │  Developer       │  Design & Media│
        │  开发者资源        │  设计与媒体     │
        ├─────────────────┼─────────────────┤
        │  Games           │  Knowledge     │
        │  游戏娱乐         │  知识阅读       │
        ├─────────────────┼─────────────────┤
        │  Finance         │  Lifestyle     │
        │  财务商业         │  生活服务       │
        └─────────────────┴─────────────────┘
                          ↓
              网站详情 + 专题合集 + 搜索筛选
```

### 2.2 八大主分类

数据文件：`src/data/directory/categories.json`

| 顺序 | id | English | 中文 | 图标 |
|---:|---|---|---|---|
| 1 | `education` | Education | 教育学习 | `graduation-cap` |
| 2 | `ai-tools` | AI & Tools | AI 与工具 | `wand-sparkles` |
| 3 | `developer` | Developer | 开发者资源 | `code` |
| 4 | `design-media` | Design & Media | 设计与媒体 | `palette` |
| 5 | `games` | Games | 游戏娱乐 | `zap` |
| 6 | `knowledge` | Knowledge | 知识阅读 | `book-open` |
| 7 | `finance` | Finance | 财务商业 | `wallet` |
| 8 | `lifestyle` | Lifestyle | 生活服务 | `heart` |

每个主分类自带 2–4 个子分类（如 `education → online-courses / kids-learning / exam-prep / language-learning`）。站点条目的 `categories` 恒为 `[主分类 id, 子分类 id]` 两元数组，保证筛选逻辑简单可预测。

> 注意：`games` 分类收录的是**站外**游戏门户与寓教于乐网站，与 ToolWild 站内 `/games/` 不重叠；两者在 UI 上要互相区分，避免用户误以为是同一批内容。

### 2.3 五组专题合集

数据文件：`src/data/directory/collections.json`。合集是**跨分类的人工策展**，一个站点可同时属于多个合集。

| id | 中文名 | 站点 |
|---|---|---|
| `comprehensive-learning` | 综合学习 | Khan Academy、BBC Bitesize、国家中小学智慧教育平台 |
| `science-for-kids` | 科普知识 | NASA Space Place、National Geographic Kids、TED-Ed、PhET |
| `coding-for-kids` | 编程启蒙 | Scratch、Code.org、Blockly Games |
| `english-reading` | 阅读英语 | Oxford Owl、Starfall、Storyline Online |
| `math-and-logic` | 数学逻辑 | Math Playground、NRICH、PhET、Khan Academy |

> **种子数据的现实情况**：需求点名的 15 个站点高度集中在教育与少儿学习，八大分类里另外六类目前**没有条目**。这不是数据齐全的状态。Phase 1 上线前必须补齐 AI、开发者、设计、游戏、财务、生活六类各至少 6 条，否则分类页会出现空页，影响 SEO 与体验。

### 2.4 与既有规划模块的关系

`features.js` 里已有 `resources: false`（path `resources`）和 `learning: false`（path `learning`）两个规划项，与 Directory 存在职责重叠。**建议以 `directory` 为统一落点**：启用 Directory 时，`resources` / `learning` 的诉求分别映射到专题合集与 `education` 分类，不再单独建站；两者保持 false，或在 Phase 3 加重定向。此决策需在 Phase 1 立项时确认。

---

## 3. 数据模型

三份 JSON 均带 `version` / `updatedAt` / `note`，便于后续迁移与人工维护。

### 3.1 `sites.json`

单条站点字段（与需求给出的 Khan Academy 样例完全一致，未擅自增删）：

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | string | 唯一、小写连字符 | URL 与合集引用用的稳定标识 |
| `name` | string | 必填 | 英文站名 |
| `nameZh` | string | 可选 | 有官方中文名时填写 |
| `url` | string | http(s) | 目标站首页 |
| `description` | string | 1–160 字符 | 英文简介 |
| `descriptionZh` | string | 1–160 字符 | 中文简介 |
| `categories` | string[2] | `[主分类, 子分类]` | 必须存在于 categories.json |
| `tags` | string[] | 小写连字符 | 搜索与筛选的补充维度 |
| `ageRange` | string[] | 枚举 `5-8 / 9-12 / 13-18` | 少儿资源专用 |
| `languages` | string[] | 如 `English` / `Chinese` | 界面语言 |
| `pricing` | enum | `free / freemium / paid` | 不做价格排序，只做展示 |
| `featured` | boolean | — | 首页精选位 |
| `verifiedAt` | date | `YYYY-MM-DD` | 最后一次人工确认链接可访问 |

样例：

```json
{
  "id": "khan-academy",
  "name": "Khan Academy",
  "url": "https://www.khanacademy.org/",
  "description": "Free online courses and learning resources.",
  "descriptionZh": "提供免费的在线课程和学习资源。",
  "categories": ["education", "online-courses"],
  "tags": ["free", "math", "science"],
  "ageRange": ["5-8", "9-12", "13-18"],
  "languages": ["English"],
  "pricing": "free",
  "featured": true,
  "verifiedAt": "2026-12-04"
}
```

### 3.2 `categories.json`

顶层 `categories[]`，每条含 `id / name / nameZh / description / descriptionZh / icon / accent / order / subcategories[]`。`subcategories[]` 含 `id / name / nameZh`。`icon` 必须取自 `src/data/icons.json` 现有键，避免引入新图标资产。

### 3.3 `collections.json`

顶层 `collections[]`，每条含 `id / name / nameZh / description / descriptionZh / siteIds[] / ageRange[] / featured / order / verifiedAt`。`siteIds` 必须全部能在 `sites.json` 中解析到。

### 3.4 校验规则（Phase 1 实现为脚本）

1. `id` 全局唯一，且跨三份文件不冲突。
2. `categories[0]` 必须是八大主分类之一；`categories[1]` 必须是该主分类下的子分类。
3. `collections[].siteIds` 不得含悬空 id。
4. `url` 必须是 https（个别仅 http 的站点需单独白名单）。
5. `verifiedAt` 距今超过 180 天的条目标记为「待复核」，不自动下线，但退出精选位。
6. 中英文字段都不得为空——这是双语站，不允许只用英文糊弄中文页。

---

## 4. 技术架构

### 4.1 目标目录结构

按需求给定的结构落地， Phase 1 才创建页面目录：

```
src/
├── data/
│   └── directory/          ← 本次已落地
│       ├── sites.json
│       ├── categories.json
│       └── collections.json
├── components/
│   └── directory/
│       ├── SiteCard.astro
│       ├── CategoryCard.astro
│       ├── SearchBar.astro
│       ├── FilterPanel.astro
│       └── SiteGrid.astro
└── pages/
    ├── directory/
    │   ├── index.astro
    │   └── [category]/
    │       └── index.astro
    ├── sites/
    │   └── [slug].astro
    └── collections/
        └── [slug].astro
```

中文页沿用项目惯例，镜像到 `src/pages/zh/directory/`、`src/pages/zh/sites/`、`src/pages/zh/collections/`。

### 4.2 路由设计

| 路径 | 内容 |
|---|---|
| `/directory/` | 分类总览 + 精选站点 + 合集入口 |
| `/directory/[category]/` | 单一主分类下的站点列表，带子分类筛选 |
| `/sites/[slug]/` | 单站点详情：简介、标签、同类推荐、外链跳转 |
| `/collections/[slug]/` | 专题合集详情页 |
| `/zh/...` | 上述四类的中文版本 |

### 4.3 与现有体系的整合点

| 体系 | 接入方式 |
|---|---|
| `features.js` | `directory: false`，与页面目录同步启用 |
| `nav.js` | 已登记 order 12、primary false，启用后进「更多」菜单 |
| i18n | `nav.directory` 中英文案已补，页面文案另建独立字典文件 |
| `lib/site.js` | Phase 1 增加 `directoryUrl / directoryCategoryUrl / siteUrl / collectionUrl` |
| `sitemap.xml.js` | Phase 1 按 `isEnabled('directory')` 分流输出四类 URL |
| `verify-build.mjs` / `check-project.mjs` | Phase 1 增加目录页专项校验，沿用「开关与页面同步」规则 |
| 设计令牌 | 复用 `global.css` 的 `--bg / --text / --border / --accent` 与深色模式，不另起样式体系 |

### 4.4 搜索与筛选

一期用**静态索引**，不引入服务器 API：构建期把 `sites.json` 生成一份轻量索引（id + 双语名称 + 简介 + tags + 分类），前端做大小写不敏感的子串匹配，配合分类、标签、年龄、语言、价格的多维筛选。

选择理由：站点总量在数十到数百条量级，静态索引足够；符合 ToolWild「不上传、无服务器」的整体承诺；避免为导航页引入搜索服务。若后续条目数超过约 2000 或需要模糊/语义搜索，再评估本地 WebWorker 索引或外部服务。

### 4.5 组件职责

- `CategoryCard`：主分类入口卡片，显示中英名称、图标、站点数。
- `SiteCard`：站点条目，显示名称、双语简介、标签、价格、外链标识，**不显示抓取内容**。
- `SearchBar`：受控输入，触发索引匹配，键盘可达（`role="search"`）。
- `FilterPanel`：分类 / 年龄 / 语言 / 价格筛选，状态同步到 URL query，便于分享。
- `SiteGrid`：结果容器，负责空状态与"重置筛选"。

---

## 5. SEO 与内容策略

| 项目 | 规则 |
|---|---|
| Title 模板（英文） | `Discover Useful Websites & Tools | {Category} | ToolWild` |
| Title 模板（中文） | `{分类}网站导航 - 发现优质网站与工具 | ToolWild` |
| Description | 从分类 / 合集的 `descriptionZh` / `description` 生成，不写空模板 |
| JSON-LD | 列表页用 `CollectionPage` + `ItemList`；详情页用 `WebSite` + `BreadcrumbList` |
| hreflang | 每个 URL 输出 en / zh-CN / x-default，沿用现有 sitemap 逻辑 |
| sitemap | 四类 URL 全量进入，按 `updatedAt` 设置 `lastmod` |
| 外链属性 | `target="_blank" rel="noopener noreferrer"`，并标注「外部网站」 |
| 链接治理 | `verifiedAt` 超 180 天退出精选；`check-project` 增加 URL 格式与 id 引用校验 |

> 首页 title 建议直接用定位语：`Discover Useful Websites, Tools and Learning Resources | ToolWild`；中文：`发现优质网站、实用工具和学习资源 | ToolWild`。

---

## 6. 实施路线图

### Phase 0 — 规划与数据规范（**本次完成**）

- [x] 确立中英文定位、边界、目标用户
- [x] 八大分类 + 五组专题合集信息架构
- [x] 三份 JSON 数据规范与 15 条种子数据
- [x] `features.directory = false` 与导航项登记
- [x] 中英导航文案
- [ ] **待办**：补齐另外六大分类各 ≥6 条站点
- [ ] **待办**：逐条 HEAD 校验 15 个种子 URL 并更新 `verifiedAt`

### Phase 1 — 核心目录可用

- 建 `/directory/`、`/directory/[category]/`、`/sites/[slug]/`、`/collections/[slug]/` 及中文镜像
- 实现五个组件与静态搜索索引
- 接入 `lib/site.js`、sitemap、两个校验脚本
- 打开 `features.directory = true`
- 验收：四类页面可访问、筛选可用、移动端无溢出、深色模式可读、构建与校验通过

### Phase 2 — 策展与质量

- 专题合集完整落地，首页精选位运营位
- 链接可用性巡检脚本（`verifiedAt` 自动提醒）
- `WebSite` / `BreadcrumbList` 结构化数据完整覆盖
- 验收：每个站点至少属于一个合集，`check-project` 零错误

### Phase 3 — 发现效率

- URL query 同步筛选状态、结果可分享
- 近期新增 / 最近复核排序
- 与 `resources` / `learning` 规划项的合并与重定向决策落地
- 验收：搜索与筛选组合正确，无死链

### Phase 4 — 规模化

- 条目数上量后的索引性能评估（Worker / 分页）
- 多语言站点扩展（西语、日语等）
- 社区投稿与审核流程（如需）

---

## 7. 质量保障与验收

| 层面 | 要求 |
|---|---|
| 数据校验 | 独立脚本检查 id 唯一、分类引用、合集引用、URL 协议、双语字段非空 |
| 单元测试 | 覆盖筛选组合、搜索匹配、合集解析、排序 |
| 浏览器冒烟 | 首页 / 分类页 / 详情页 / 合集页；键盘搜索；移动端；深色模式 |
| 构建校验 | `npm run build`、`npm run verify`、`npm run check:project` 全绿 |
| 线上验证 | 启用后逐 URL 200、sitemap 条目、hreflang、缓存头、控制台无异常 |
| 回归 | 现有 Tools / Software / Finance / Games 页面不受影响 |

---

## 8. 风险与开放问题

1. **数据新鲜度**：外链会失效、站点会改版。靠 `verifiedAt` + 定期巡检缓解，不能一次性录完就不管。
2. **种子数据偏科**：15 条里 14 条与学习教育相关，六类空分类会在 Phase 1 显得单薄，必须先补数据再开页面。
3. **与 `resources` / `learning` 重复**：Phase 1 前需拍板合并方案，否则导航里会出现两个语义相近的模块。
4. **外链合规**：部分站点有区域访问限制或广告策略，`target="_blank"` 与「外部网站」标识是底线；不镜像任何第三方内容。
5. **License**：站点名称与 logo 属各自权利人。一期只用文字名称，不抓取 favicon/logo，规避商标与版权风险；若要图标需逐站确认授权。
6. **排序公正**：`featured` 由编辑设定，需留下决策依据；不按商业合作排序。

---

## 9. 本次改动清单

| 类型 | 文件 | 变化 |
|---|---|---|
| 新增 | `src/data/directory/sites.json` | 15 条种子站点 |
| 新增 | `src/data/directory/categories.json` | 八大分类 + 子分类 |
| 新增 | `src/data/directory/collections.json` | 五组专题合集 |
| 新增 | 本文档 | 正式长期规划 v1.0 |
| 修改 | `src/config/features.js` | 增加 `directory: false`（规划中） |
| 修改 | `src/data/nav.js` | 增加 `directory` 导航项（order 12，primary false） |
| 修改 | `src/i18n/en.js` | `nav.directory = 'Website Directory'` |
| 修改 | `src/i18n/zh.js` | `nav.directory = '网站导航'` |

**未改动**：无页面、无路由、无 sitemap、无线上可见内容。因开关仍为 false，`check-project` 要求 `src/pages/directory/` 不得存在，本次也未创建。

---

## 10. 验收状态

| 检查 | 结果 |
|---|---|
| JSON 语法与引用完整性 | 通过：8 分类 / 28 子分类 / 15 站点 / 5 合集，id 无重复、引用无悬空、全部 https、双语字段非空 |
| `npm run check:project` | 通过（工具 28 / Astro 108 / 图标 119） |
| `npm run build` | 通过，154 页（与立项前一致） |
| `npm run verify` | 通过（154 页 / sitemap 154 条 / 76 chunks） |
| 未启用模块检查 | `dist/directory/`、`dist/sites/`、`dist/collections/` 均不存在；首页无 `/directory/` 链接；sitemap 无相关条目 |

### 数据分布实测

| 分类 | 站点数 |
|---|---:|
| education | 10 |
| games | 2 |
| knowledge | 3 |
| ai-tools / developer / design-media / finance / lifestyle | **0** |

这印证了第 2.3 节的风险：Phase 1 开页面之前，**六个空分类必须先补数据**，否则分类导航会出现空页。

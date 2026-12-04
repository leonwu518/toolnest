/**
 * 项目完整性自检：新增工具后运行 `npm run check:project`。
 * 校验：工具注册 / UI 组件 / 逻辑脚本 / 中英文文案 / Lucide 图标 / 构建产物页面
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
const errors = [];
const warnings = [];

const { tools, toolsByCategory } = await import('../src/data/tools.js');
const { categories } = await import('../src/data/categories.js');
const zh = (await import('../src/i18n/zh-tools.js')).default;
const en = (await import('../src/i18n/en-tools.js')).default;
const icons = JSON.parse(read('src/data/icons.json'));

// 1. 每个工具必须有组件、脚本、双语文案
for (const tool of tools) {
  const ui = `src/tools/${tool.category}/${tool.slug}.astro`;
  const js = `src/scripts/tools/${tool.slug}.js`;
  if (!exists(ui)) errors.push(`缺少 UI 组件: ${ui}`);
  if (!exists(js)) errors.push(`缺少逻辑脚本: ${js}`);
  for (const [name, dict] of [['zh', zh], ['en', en]]) {
    const t = dict[tool.slug];
    if (!t) { errors.push(`${name} 缺少工具文案: ${tool.slug}`); continue; }
    for (const key of ['name', 'desc', 'short', 'seoTitle', 'seoDesc']) {
      if (!t[key]) errors.push(`${name}.${tool.slug} 缺少字段 ${key}`);
    }
    if (!t.howto?.steps?.length) errors.push(`${name}.${tool.slug} 缺少使用说明`);
    if (!t.faqs?.length) errors.push(`${name}.${tool.slug} 缺少 FAQ`);
    if (!t.ui || Object.keys(t.ui).length < 5) errors.push(`${name}.${tool.slug} 缺少界面文案`);
  }
}

// 1b. 已发布棋类：棋盘 UI、双语文案、SEO 字段缺一不可
/* 棋类走的是 data/games.js 注册表 + i18n/games-*.js + i18n 大字典的三段式注册，
 * 少注册任何一段都会出现「页面能构建但标题为空」的静默故障，所以在这里兜住。 */
const { liveGames } = await import('../src/data/games.js');
const gamesEn = (await import('../src/i18n/games-en.js')).default;
const gamesZh = (await import('../src/i18n/games-zh.js')).default;
const bigEn = (await import('../src/i18n/en.js')).default;
const bigZh = (await import('../src/i18n/zh.js')).default;
/* 益智游戏文案在独立文件里，导出名不能用 slug 直接转换（'2048' 不是合法标识符） */
const puzzleEn = await import('../src/i18n/puzzle-en.js');
const puzzleZh = await import('../src/i18n/puzzle-zh.js');
const puzzleKey = { '2048': 'puzzle2048', sudoku: 'sudoku' };
/* chinese-chess 在文案文件里导出为 chineseChess */
const gameKey = (slug) => slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const PUZZLE_FIELDS = ['name', 'h1', 'tagline', 'seoTitle', 'seoDesc', 'lead', 'howto', 'rules', 'tips', 'faqs', 'ui', 'disclaimer'];

for (const game of liveGames) {
  const ui = `src/games/${game.slug}.astro`;
  if (!exists(ui)) errors.push(`缺少游戏 UI: ${ui}`);

  if (game.category === 'puzzle') {
    if (!exists('src/styles/puzzle.css')) errors.push('益智游戏样式缺失: src/styles/puzzle.css');
    if (!exists('src/templates/PuzzleGamePage.astro')) errors.push('益智游戏模板缺失: src/templates/PuzzleGamePage.astro');
    const key = puzzleKey[game.slug];
    if (!key) { errors.push(`益智游戏缺少文案映射: ${game.slug}`); continue; }
    for (const [name, mod] of [['en', puzzleEn], ['zh', puzzleZh]]) {
      const entry = mod[key];
      if (!entry) { errors.push(`${name} 益智文案缺少 ${game.slug}（puzzle-${name}.js）`); continue; }
      for (const field of PUZZLE_FIELDS) {
        if (!entry[field] || (Array.isArray(entry[field]) && entry[field].length === 0)) {
          errors.push(`${name}.${game.slug} 缺少字段 ${field}`);
        }
      }
      if ((entry.howto || []).length < 3) errors.push(`${name}.${game.slug} 玩法说明少于 3 步`);
      if ((entry.rules || []).length < 4) errors.push(`${name}.${game.slug} 规则少于 4 条`);
      if ((entry.tips || []).length < 3) errors.push(`${name}.${game.slug} 技巧少于 3 条`);
      if ((entry.faqs || []).length < 4) errors.push(`${name}.${game.slug} FAQ 少于 4 条`);
      for (const field of ['score', 'best', 'newGame', 'undo']) {
        if (game.slug === '2048' && !entry.ui?.[field]) errors.push(`${name}.${game.slug} 缺少界面文案 ${field}`);
      }
      for (const field of ['difficulty', 'newPuzzle', 'undo', 'hint', 'check', 'notes']) {
        if (game.slug === 'sudoku' && !entry.ui?.[field]) errors.push(`${name}.${game.slug} 缺少界面文案 ${field}`);
      }
    }
    if (!bigEn.games?.[game.slug]) errors.push(`en.games 未注册 ${game.slug}（i18n/en.js）`);
    if (!bigZh.games?.[game.slug]) errors.push(`zh.games 未注册 ${game.slug}（i18n/zh.js）`);
    continue;
  }

  if (game.slug === 'go' && !exists('src/styles/go.css')) errors.push('围棋样式缺失: src/styles/go.css');
  for (const [name, dict, big] of [['en', gamesEn, bigEn], ['zh', gamesZh, bigZh]]) {
    const entry = dict[gameKey(game.slug)];
    if (!entry) { errors.push(`${name} 棋类文案缺少 ${game.slug}（games-${name}.js）`); continue; }
    for (const key of ['name', 'h1', 'tagline', 'seoTitle', 'seoDesc', 'lead', 'howto', 'pieces', 'terms', 'faqs', 'ui', 'disclaimer']) {
      if (!entry[key] || (Array.isArray(entry[key]) && entry[key].length === 0)) {
        errors.push(`${name}.${game.slug} 缺少字段 ${key}`);
      }
    }
    if ((entry.howto || []).length < 3) errors.push(`${name}.${game.slug} 使用说明少于 3 步`);
    if ((entry.faqs || []).length < 3) errors.push(`${name}.${game.slug} FAQ 少于 3 条`);
    if (!big.games || !big.games[game.slug]) errors.push(`${name}.games 未注册 ${game.slug}（i18n/${name}.js）`);
  }
}

// 2. 所有 <Icon name="..."> 必须有对应图标数据
const astroFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(rel);
    else if (entry.name.endsWith('.astro')) astroFiles.push(rel);
  }
}
walk('src');
const usedIcons = new Set();
for (const file of astroFiles) {
  const text = read(file);
  for (const m of text.matchAll(/<Icon[^>]*\bname="([a-z0-9-]+)"/g)) usedIcons.add(m[1]);
  for (const m of text.matchAll(/\bicon:\s*'([a-z0-9-]+)'/g)) usedIcons.add(m[1]);
}
for (const t of tools) usedIcons.add(t.icon);
for (const c of categories) usedIcons.add(c.icon);
for (const file of ['src/i18n/zh.js', 'src/i18n/en.js']) {
  for (const m of read(file).matchAll(/\bicon:\s*'([a-z0-9-]+)'/g)) usedIcons.add(m[1]);
}
for (const name of usedIcons) {
  if (!icons[name]) warnings.push(`图标未生成: ${name}（将回退为 circle-dot）`);
}

// 3. 工具脚本不能引用不存在的 data-role（仅提示，实际由冒烟测试覆盖）
const roles = new Set();
for (const file of fs.readdirSync(path.join(root, 'src/scripts/tools'))) {
  if (!file.endsWith('.js')) continue;
  const text = read(`src/scripts/tools/${file}`);
  for (const m of text.matchAll(/role\('([a-z0-9-]+)'\)/g)) roles.add(m[1]);
}

// 5. 模块开关与页面目录必须一致：开启必须有页面，关闭必须没有页面
const { features } = await import('../src/config/features.js');
const { enabledModules } = await import('../src/data/nav.js');
const zhDict = (await import('../src/i18n/zh.js')).default;
const enDict = (await import('../src/i18n/en.js')).default;

/* 目录名跟 nav.js 的 path 走，不跟 features 的键走：
 * 键可以用驼峰（socialSecurity），路径必须是连字符（social-security），
 * 两者恰好相同的模块（tools/finance/software）掩盖了这个区别。 */
const { MODULES } = await import('../src/data/nav.js');
for (const m of MODULES) {
  const on = features[m.id] === true;
  for (const dir of [`src/pages/${m.path}`, `src/pages/zh/${m.path}`]) {
    if (on && !exists(dir)) errors.push(`模块 ${m.id} 已启用，但缺少页面目录 ${dir}`);
    if (!on && exists(dir)) errors.push(`模块 ${m.id} 未启用，却存在页面目录 ${dir}（会被构建并可能被收录）`);
  }
  if (!on && exists(`dist/${m.path}`)) errors.push(`模块 ${m.id} 未启用，但产物中存在 dist/${m.path}`);
}

// 已启用模块必须有导航文案，否则导航会出现空链接
for (const m of enabledModules) {
  for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
    if (!dict.nav?.[m.labelKey]) errors.push(`${name} 缺少导航文案 nav.${m.labelKey}（模块 ${m.id}）`);
  }
}

// 6. 财务计算器：数据、文案、组件三者齐全才允许上线
const fin = await import('../src/data/finance.js');
const iconData = JSON.parse(fs.readFileSync('src/data/icons.json', 'utf8'));
const widthOf = (str) => [...String(str)].reduce(
  (n, ch) => n + (/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 2 : 1), 0);

if (features.finance) {
  if (fin.liveCalculators.length < 3) {
    errors.push(`财务模块已启用，但只发布了 ${fin.liveCalculators.length} 个计算器（少于 3 个不要开栏目）`);
  }

  const seenSlug = new Set();
  const seenOrder = new Set();
  for (const c of fin.FINANCE_CALCULATORS) {
    if (!/^[a-z0-9-]+$/.test(c.slug || '')) errors.push(`财务计算器 slug 只能用小写字母、数字、连字符: ${c.slug}`);
    if (seenSlug.has(c.slug)) errors.push(`财务计算器 slug 重复: ${c.slug}`);
    seenSlug.add(c.slug);
    if (seenOrder.has(c.order)) errors.push(`财务计算器 order 重复: ${c.order}（${c.slug}）`);
    seenOrder.add(c.order);
    if (!iconData[c.icon]) errors.push(`财务计算器 ${c.slug} 的图标 ${c.icon} 不在 icons.json 里`);
    if (!['live', 'planned'].includes(c.status)) errors.push(`财务计算器 ${c.slug} 的 status 只能是 live 或 planned`);

    if (c.status === 'planned') {
      /* 未发布的条目：必须有说明，且不得留下页面或组件，否则会被构建 */
      if (!c.note) errors.push(`未发布的财务计算器 ${c.slug} 必须写 note 说明为什么还没上`);
      if (exists(`src/pages/finance/${c.slug}.astro`) || exists(`src/finance/${c.slug}.astro`)) {
        errors.push(`未发布的财务计算器 ${c.slug} 不应存在页面或组件`);
      }
      continue;
    }

    /* live：组件必须在位 */
    if (!exists(`src/finance/${c.slug}.astro`)) errors.push(`财务计算器 ${c.slug} 缺少 UI 组件 src/finance/${c.slug}.astro`);

    /* 相关推荐只能指向真实存在且已发布的计算器 */
    for (const r of c.related || []) {
      if (!fin.calculatorBySlug[r]) errors.push(`财务计算器 ${c.slug} 的相关推荐 ${r} 不存在`);
      else if (fin.calculatorBySlug[r].status !== 'live') errors.push(`财务计算器 ${c.slug} 的相关推荐 ${r} 尚未发布`);
    }

    for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
      const t = dict.finance?.[c.slug];
      if (!t) { errors.push(`${name} 缺少财务计算器文案 finance.${c.slug}`); continue; }
      for (const key of ['name', 'h1', 'tagline', 'seoTitle', 'seoDesc', 'lead', 'disclaimer']) {
        if (!t[key]) errors.push(`${name}.finance.${c.slug} 缺少字段 ${key}`);
      }
      if (widthOf(t.seoTitle) > 60) errors.push(`${name}.finance.${c.slug} 的 seoTitle 超 60 显示宽度（${widthOf(t.seoTitle)}）`);
      if (widthOf(t.seoDesc) > 160) errors.push(`${name}.finance.${c.slug} 的 seoDesc 超 160 显示宽度（${widthOf(t.seoDesc)}）`);
      if (!t.ui || Object.keys(t.ui).length < 20) errors.push(`${name}.finance.${c.slug} 的 ui 文案不足（${Object.keys(t.ui || {}).length} 项）`);
      for (const key of ['reset', 'copy', 'errorInput']) {
        if (!t.ui?.[key]) errors.push(`${name}.finance.${c.slug} 的 ui 缺少 ${key}`);
      }
      if (!Array.isArray(t.faqs) || t.faqs.length < 3) errors.push(`${name}.finance.${c.slug} 的 FAQ 少于 3 条`);
      else if (t.faqs.some((f) => !f.q || !f.a)) errors.push(`${name}.finance.${c.slug} 的 FAQ 有空问题或空答案`);
      if (!Array.isArray(t.formulas) || t.formulas.length < 1) errors.push(`${name}.finance.${c.slug} 缺少公式说明`);
      else if (t.formulas.some((f) => !f.expr)) errors.push(`${name}.finance.${c.slug} 的公式缺少表达式`);
    }
  }

  /* 栏目页文案 */
  for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
    const idx = dict.financeIndex;
    if (!idx) { errors.push(`${name} 缺少 financeIndex 文案`); continue; }
    for (const key of ['name', 'h1', 'title', 'desc', 'lead', 'listTitle', 'note', 'plannedTitle', 'plannedNote']) {
      if (!idx[key]) errors.push(`${name}.financeIndex 缺少字段 ${key}`);
    }
    /* 栏目页的 title / desc 也要卡宽度：英文 desc 很容易写到 200 字以上，搜索结果里会被截断 */
    if (widthOf(idx.title) > 60) errors.push(`${name}.financeIndex 的 title 超 60 显示宽度（${widthOf(idx.title)}）`);
    if (widthOf(idx.desc) > 160) errors.push(`${name}.financeIndex 的 desc 超 160 显示宽度（${widthOf(idx.desc)}）`);
  }
}

// 5b. 免费软件数据完整性：一条数据要能独立撑起一个详情页
const { SOFTWARE, SOFTWARE_CATEGORIES, activeSoftwareCategories, relatedSoftware } = await import('../src/data/software.js');
const { isEnabled } = await import('../src/config/features.js');
const width = (str) => [...String(str)].reduce((n, ch) => n + (/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 2 : 1), 0);

if (!isEnabled('software')) {
  if (exists('src/pages/software')) errors.push('软件模块未启用，却存在 src/pages/software（会被构建并可能被收录）');
} else {
  if (SOFTWARE.length < 3) errors.push(`软件数量 ${SOFTWARE.length} 款，少于 3 款不要上线（空列表比没有更伤）`);
  const catIds = new Set(SOFTWARE_CATEGORIES.map((c) => c.id));
  const seenSlug = new Set();
  for (const s of SOFTWARE) {
    const must = ['slug', 'name', 'vendor', 'category', 'official', 'download'];
    for (const key of must) if (!s[key]) errors.push(`软件 ${s.slug || '(无 slug)'} 缺少字段 ${key}`);
    if (!/^[a-z0-9-]+$/.test(s.slug || '')) errors.push(`软件 slug 只能用小写字母、数字、连字符: ${s.slug}`);
    if (seenSlug.has(s.slug)) errors.push(`软件 slug 重复: ${s.slug}`);
    seenSlug.add(s.slug);
    if (catIds.has(s.slug)) errors.push(`软件 slug 与分类 id 冲突: ${s.slug}（会导致 /software/${s.slug}/ 路由重复）`);
    if (!catIds.has(s.category)) errors.push(`软件 ${s.slug} 的分类 ${s.category} 不存在`);
    for (const [lang, label] of [['en', '英文'], ['zh', '中文']]) {
      for (const key of ['tagline', 'summary', 'seoTitle', 'seoDesc']) {
        if (!s[key]?.[lang]) errors.push(`软件 ${s.slug} 缺少${label} ${key}`);
      }
      if (s.features?.[lang]?.length < 3) errors.push(`软件 ${s.slug} 的${label}功能点少于 3 条`);
      if (s.license && !s.license[lang]) errors.push(`软件 ${s.slug} 缺少${label}许可证说明`);
      if (width(s.seoTitle?.[lang]) > 60) errors.push(`软件 ${s.slug} 的${label} seoTitle 超 60 显示宽度（${width(s.seoTitle[lang])}）`);
      if (width(s.seoDesc?.[lang]) > 160) errors.push(`软件 ${s.slug} 的${label} seoDesc 超 160 显示宽度（${width(s.seoDesc[lang])}）`);
    }
    /* 安全与版权：只跳官方站点，不给安装包直链，不打第三方 Logo */
    for (const key of ['official', 'download']) {
      const url = s[key] || '';
      if (!/^https:\/\//.test(url)) errors.push(`软件 ${s.slug} 的 ${key} 必须是 https 地址`);
      if (/toolwild\.com/.test(url)) errors.push(`软件 ${s.slug} 的 ${key} 不能指向本站（本站不托管安装包）`);
      if (/\.(exe|msi|dmg|pkg|zip|7z|deb|rpm)(\?|$)/i.test(url)) errors.push(`软件 ${s.slug} 的 ${key} 指向安装包文件，应改为官方页面`);
    }
    if (!s.logo?.mark || !s.logo?.color) errors.push(`软件 ${s.slug} 缺少字母标（logo.mark / logo.color）`);
    /* 图标：只允许本地托管的官方原件，禁止热链官方站点（会被当盗链，也随时失效） */
    if (s.logo?.src) {
      const src = s.logo.src;
      if (!src.startsWith('/software-logos/')) errors.push(`软件 ${s.slug} 的图标必须放在 /software-logos/ 下（当前 ${src}）`);
      if (/^https?:/i.test(src)) errors.push(`软件 ${s.slug} 的图标不能直接引用远程地址（会被当盗链，也可能失效）`);
      if (!/\.(svg|png|webp)$/i.test(src)) errors.push(`软件 ${s.slug} 的图标只接受 svg / png / webp`);
      const file = path.join('public', src.replace(/^\//, ''));
      if (/^https?:/i.test(src)) { /* 远程地址已单独报错，不再拼本地路径 */ }
      else if (!fs.existsSync(file)) errors.push(`软件 ${s.slug} 的图标文件不存在：public${src}`);
      else if (fs.statSync(file).size > 200 * 1024) errors.push(`软件 ${s.slug} 的图标超过 200KB（${Math.round(fs.statSync(file).size / 1024)}KB），应压缩`);
      if (!s.logo.source) errors.push(`软件 ${s.slug} 用了官方图标，但没写来源 logo.source（无法溯源就不能用）`);
      else {
        if (!/^https:\/\//.test(s.logo.source)) errors.push(`软件 ${s.slug} 的图标来源必须是 https 地址`);
        /* 来源必须是该软件的官方域名或官方代码托管地址，防止拿第三方图站顶替 */
        const host = new URL(s.logo.source).hostname.replace(/^www\./, '');
        const officialHost = new URL(s.official).hostname.replace(/^www\./, '');
        const okHost = host === officialHost || /(^|\.)(github\.com|gitlab\.gnome\.org|gnome\.org)$/.test(host) || host.endsWith(officialHost) || officialHost.endsWith(host);
        if (!okHost) errors.push(`软件 ${s.slug} 的图标来源 ${host} 与官网 ${officialHost} 不符，应取自项目官网或官方仓库`);
      }
    } else if (!s.logo?.note) {
      errors.push(`软件 ${s.slug} 未使用官方图标，必须用 logo.note 写明原因（缺高清图 / 商标政策限制）`);
    }
    if (s.verifiedAt && !/^\d{4}-\d{2}-\d{2}$/.test(s.verifiedAt)) errors.push(`软件 ${s.slug} 的 verifiedAt 格式应为 YYYY-MM-DD`);
    if (relatedSoftware(s.slug, 4).length < 3 && SOFTWARE.length >= 4) errors.push(`软件 ${s.slug} 的相关推荐不足 3 条`);
  }
  for (const c of SOFTWARE_CATEGORIES) {
    const n = SOFTWARE.filter((s) => s.category === c.id).length;
    if (n === 0 && activeSoftwareCategories.some((x) => x.id === c.id)) errors.push(`分类 ${c.id} 被标记为已上线但没有软件`);
  }
  for (const c of activeSoftwareCategories) {
    for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
      const t = dict.softwareCategories?.[c.id];
      if (!t) { errors.push(`${name} 缺少软件分类文案 softwareCategories.${c.id}`); continue; }
      for (const key of ['name', 'h1', 'title', 'desc', 'lead']) {
        if (!t[key]) errors.push(`${name}.softwareCategories.${c.id} 缺少字段 ${key}`);
      }
    }
  }
}

// 7. 社保与退休：参数、文案、组件、地区声明四者必须自洽
if (isEnabled('socialSecurity')) {
  const { SS_CALCULATORS, liveCalculators: ssLive, GUIDES } = await import('../src/data/social-security/calculators.js');
  const { REGIONS, policyErrors, paramValue, POLICY_AS_OF } = await import('../src/data/social-security/policy/index.js');
  const { validatePolicyEntry } = await import('../src/data/social-security/policy/schema.js');

  /* 7.1 政策参数：9 个必需字段、official 必须有政府原文、unverified 不许带数字 */
  for (const msg of policyErrors()) errors.push(`社保政策参数：${msg}`);

  /* 7.2 地区就绪声明必须与参数一致，防止「声明可用但查不到数」'
   *     以及反过来的「参数挂了但页面不认」 */
  const MEDICAL_NEEDED = ['retire_min_years.total_male', 'retire_min_years.total_female', 'retire_min_years.local_actual'];
  for (const r of REGIONS) {
    const got = MEDICAL_NEEDED.filter((n) => paramValue({ region: r.id, policyType: 'medical_insurance', name: n, asOf: POLICY_AS_OF }) !== null);
    if (r.medicalReady && got.length !== MEDICAL_NEEDED.length) {
      errors.push(`地区 ${r.id} 声明医保可用，但只取到 ${got.length}/${MEDICAL_NEEDED.length} 个必需参数`);
    }
    if (!r.medicalReady && got.length > 0) {
      errors.push(`地区 ${r.id} 声明医保不可用，却挂了 ${got.join('、')} 参数`);
    }
  }

  /* 7.3 计算器注册表 */
  if (ssLive.length < 3) errors.push(`社保模块已启用，但只发布了 ${ssLive.length} 个计算器（少于 3 个不要开栏目）`);
  const seen = new Set();
  const orders = new Set();
  for (const c of SS_CALCULATORS) {
    if (seen.has(c.slug)) errors.push(`社保计算器 slug 重复：${c.slug}`);
    seen.add(c.slug);
    if (orders.has(c.order)) errors.push(`社保计算器 order 重复：${c.order}`);
    orders.add(c.order);
    if (!['live', 'planned'].includes(c.status)) errors.push(`社保计算器 ${c.slug} 的 status 非法：${c.status}`);
    if (!icons[c.icon]) errors.push(`社保计算器 ${c.slug} 的图标不存在：${c.icon}`);
    if (!Array.isArray(c.needs) || c.needs.length === 0) errors.push(`社保计算器 ${c.slug} 未声明依赖的政策类型 needs`);
    const hasPage = exists(`src/social-security/${c.slug}.astro`);
    const hasScript = exists(`src/scripts/social-security/${c.slug.replace(/-calculator$/, '')}.js`);
    if (c.status === 'live' && !hasPage) errors.push(`社保计算器 ${c.slug} 已发布，但缺少组件 src/social-security/${c.slug}.astro`);
    if (c.status === 'planned') {
      if (!c.note) errors.push(`社保计算器 ${c.slug} 未发布，必须写 note 说明原因`);
      if (hasPage) errors.push(`社保计算器 ${c.slug} 未发布，却存在组件文件（会被误挂载）`);
    }
    /* 地区限定的计算器：声明的地区必须真的就绪，否则页面会空转 */
    for (const rid of c.regions || []) {
      const r = REGIONS.find((x) => x.id === rid);
      if (!r) errors.push(`社保计算器 ${c.slug} 引用了未注册地区 ${rid}`);
      else if (c.slug === 'medical-insurance' && !r.medicalReady) {
        errors.push(`社保计算器 ${c.slug} 声明支持 ${rid}，但该地区医保参数未就绪`);
      }
    }
  }

  /* 7.4 双语文案：字段齐全 + 宽度 + FAQ + 公式 + ui 键数 */
  for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
    const ss = dict.socialSecurity;
    if (!ss) { errors.push(`${name} 缺少 socialSecurity 文案`); continue; }
    if (!dict.nav?.socialSecurity) errors.push(`${name} 缺少导航文案 nav.socialSecurity`);
    const idx = dict.socialSecurityIndex;
    if (!idx) errors.push(`${name} 缺少 socialSecurityIndex 文案`);
    else {
      for (const key of ['name', 'h1', 'tagline', 'seoTitle', 'seoDesc', 'lead', 'listTitle', 'listNote', 'policyTitle', 'policyNote', 'guidesTitle', 'disclaimer']) {
        if (!idx[key]) errors.push(`${name}.socialSecurityIndex 缺少字段 ${key}`);
      }
      if (width(idx.seoTitle) > 60) errors.push(`${name}.socialSecurityIndex 的 seoTitle 超 60 显示宽度（${width(idx.seoTitle)}）`);
      if (width(idx.seoDesc) > 160) errors.push(`${name}.socialSecurityIndex 的 seoDesc 超 160 显示宽度（${width(idx.seoDesc)}）`);
    }
    for (const c of ssLive) {
      const t = ss[c.slug];
      if (!t) { errors.push(`${name}.socialSecurity 缺少 ${c.slug} 文案`); continue; }
      for (const key of ['name', 'h1', 'tagline', 'seoTitle', 'seoDesc', 'lead', 'disclaimer']) {
        if (!t[key]) errors.push(`${name}.socialSecurity.${c.slug} 缺少字段 ${key}`);
      }
      if (width(t.seoTitle) > 60) errors.push(`${name}.socialSecurity.${c.slug} 的 seoTitle 超 60 显示宽度（${width(t.seoTitle)}）`);
      if (width(t.seoDesc) > 160) errors.push(`${name}.socialSecurity.${c.slug} 的 seoDesc 超 160 显示宽度（${width(t.seoDesc)}）`);
      if (!Array.isArray(t.faqs) || t.faqs.length < 3) errors.push(`${name}.socialSecurity.${c.slug} 的 FAQ 少于 3 条`);
      else if (t.faqs.some((f) => !f.q || !f.a)) errors.push(`${name}.socialSecurity.${c.slug} 的 FAQ 有空问题或空答案`);
      if (!Array.isArray(t.formulas) || t.formulas.length < 1) errors.push(`${name}.socialSecurity.${c.slug} 缺少公式说明`);
      else if (t.formulas.some((f) => !f.expr)) errors.push(`${name}.socialSecurity.${c.slug} 的公式缺少表达式`);
      const uiKeys = Object.keys(t.ui || {});
      if (uiKeys.length < 20) errors.push(`${name}.socialSecurity.${c.slug} 的 ui 文案只有 ${uiKeys.length} 个键，页面会出现空白标签`);
      /* 中文页不能只译标题：正文长度要够，否则就是「英文标题 + 机翻」 */
      if (name === 'zh' && (t.lead || '').length < 60) errors.push(`zh.socialSecurity.${c.slug} 的 lead 只有 ${t.lead.length} 字，中文页正文不足`);
    }
    const g = dict.guidesPage;
    if (!g) errors.push(`${name} 缺少 guidesPage 文案`);
    else {
      if (!Array.isArray(g.sections) || g.sections.length < 3) errors.push(`${name}.guidesPage 少于 3 节`);
      else {
        for (const sec of g.sections) {
          if (!sec.title) errors.push(`${name}.guidesPage 有章节缺少标题`);
          if (!Array.isArray(sec.paras) || sec.paras.length < 3) errors.push(`${name}.guidesPage 章节「${sec.id}」段落少于 3 段`);
          const len = (sec.paras || []).join('').length;
          if (len < 600) errors.push(`${name}.guidesPage 章节「${sec.id}」正文只有 ${len} 字，太薄`);
        }
      }
      if (width(g.seoTitle) > 60) errors.push(`${name}.guidesPage 的 seoTitle 超 60 显示宽度（${width(g.seoTitle)}）`);
      if (width(g.seoDesc) > 160) errors.push(`${name}.guidesPage 的 seoDesc 超 160 显示宽度（${width(g.seoDesc)}）`);
    }
  }

  /* 7.5 指南目录与文案必须一一对应 */
  for (const g of GUIDES) {
    if (!icons[g.icon]) errors.push(`指南 ${g.id} 的图标不存在：${g.icon}`);
    for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
      if (!dict.guidesPage?.sections?.some((s) => s.id === g.id)) errors.push(`${name}.guidesPage 缺少章节 ${g.id}`);
    }
  }
}

/* My Links：启用时数据层、UI 与文案必须齐全；公开导出限定字段白名单 */
if (features.myLinks) {
  for (const f of [
    'src/data/my-links/defaults.js', 'src/data/my-links/public-fields.js',
    'src/scripts/my-links/db.js', 'src/scripts/my-links/normalize-url.js',
    'src/scripts/my-links/bookmarks.js', 'src/scripts/my-links/search.js',
    'src/scripts/my-links/backup.js', 'src/scripts/my-links/ui.js',
    'src/components/my-links/MyLinksApp.astro', 'src/templates/MyLinksPage.astro',
    'src/styles/my-links.css',
  ]) if (!exists(f)) errors.push(`My Links 缺少文件: ${f}`);

  const { CATEGORIES, TAGS } = await import('../src/data/my-links/defaults.js');
  const { PUBLIC_FIELDS, PRIVATE_FIELDS } = await import('../src/data/my-links/public-fields.js');
  if (CATEGORIES.length < 8) errors.push('My Links 默认分类少于 8 个');
  if (TAGS.length < 10) errors.push('My Links 默认标签少于 10 个');
  const ids = new Set();
  for (const c of CATEGORIES) {
    if (ids.has(c.id)) errors.push(`My Links 分类 id 重复: ${c.id}`);
    ids.add(c.id);
    if (!icons[c.icon]) errors.push(`My Links 分类 ${c.id} 的图标不存在: ${c.icon}`);
  }
  for (const privateField of PRIVATE_FIELDS) {
    if (PUBLIC_FIELDS.includes(privateField)) errors.push(`My Links 私人字段误入公开白名单: ${privateField}`);
  }
  for (const [name, mod] of [['en', await import('../src/i18n/my-links-en.js')], ['zh', await import('../src/i18n/my-links-zh.js')]]) {
    const t = mod.myLinks;
    if (!t?.seoTitle || !t?.seoDesc) errors.push(`${name} My Links 缺少 SEO 文案`);
    for (const key of ['navDashboard', 'navAll', 'addWebsite', 'searchPlaceholder', 'frequentOnly', 'selectFirst', 'exportPublic', 'btnImport']) {
      if (!t?.ui?.[key]) errors.push(`${name} My Links 缺少界面文案 ${key}`);
    }
    if ((t?.faqs || []).length < 3) errors.push(`${name} My Links FAQ 少于 3 条`);
  }
}

// 3b. Learn 板块：结构数据、页面、双语文案三者必须对齐
if (features.learn) {
  const {
    LEARN_CENTERS, EDUCATION_SUBJECTS, KNOWLEDGE_CATEGORIES, FAMILY_CATEGORIES, FAMILY_FUTURE, CODING_PLAN,
  } = await import('../src/data/learn.js');

  /* 已上线的内容中心必须有中英两套页面；未开放的方向绝不能带 path */
  for (const c of LEARN_CENTERS) {
    if (c.status !== 'live') { errors.push(`Learn 内容中心 ${c.id} 不是 live，不应出现在首页卡片里`); continue; }
    for (const pre of ['', 'zh/']) {
      if (!exists(`src/pages/${pre}${c.path}/index.astro`)) {
        errors.push(`Learn 内容中心 ${c.id} 已上线，但缺少页面 src/pages/${pre}${c.path}/index.astro`);
      }
    }
  }
  for (const s of EDUCATION_SUBJECTS) {
    if (s.status === 'live' && !s.path) errors.push(`Education 方向 ${s.id} 标记为 live 却没有 path`);
    if (s.status !== 'live' && s.path) errors.push(`Education 方向 ${s.id} 尚未开放，不应带 path（会生成死链）`);
    if (s.path) {
      for (const pre of ['', 'zh/']) {
        if (!exists(`src/pages/${pre}${s.path}/index.astro`)) {
          errors.push(`Education 方向 ${s.id} 指向 ${s.path}，但缺少页面 src/pages/${pre}${s.path}/index.astro`);
        }
      }
    }
    if (!icons[s.icon]) errors.push(`Education 方向 ${s.id} 的图标不存在：${s.icon}`);
  }
  for (const list of [KNOWLEDGE_CATEGORIES, FAMILY_CATEGORIES]) {
    for (const c of list) if (!icons[c.icon]) errors.push(`Learn 分类 ${c.id} 的图标不存在：${c.icon}`);
  }
  for (const t of CODING_PLAN) if (!icons[t.icon]) errors.push(`Coding 规划方向 ${t.id} 的图标不存在：${t.icon}`);

  /* 文案：四个页面各自的字段、宽度与正文长度 */
  const PAGE_KEYS = ['learnIndex', 'educationIndex', 'knowledgeIndex', 'familyIndex'];
  for (const [name, dict] of [['zh', zhDict], ['en', enDict]]) {
    for (const key of PAGE_KEYS) {
      const t = dict[key];
      if (!t) { errors.push(`${name} 缺少 ${key} 文案`); continue; }
      for (const f of ['name', 'h1', 'title', 'desc', 'lead', 'crumbHome']) {
        if (!t[f]) errors.push(`${name}.${key} 缺少字段 ${f}`);
      }
      if (t.title && widthOf(t.title) > 60) errors.push(`${name}.${key} 的 title 超 60 显示宽度（${widthOf(t.title)}）`);
      if (t.desc && widthOf(t.desc) > 160) errors.push(`${name}.${key} 的 desc 超 160 显示宽度（${widthOf(t.desc)}）`);
      /* 页面要有实质内容，不能是「标题 + 一句话」的空壳 */
      if (t.lead && t.lead.length < 80) errors.push(`${name}.${key} 的 lead 只有 ${t.lead.length} 字，正文太薄`);
    }
    /* 分类卡文案必须覆盖数据里的每一项，否则页面会出现空标题 */
    for (const [list, holder, field] of [
      [EDUCATION_SUBJECTS, dict.educationIndex?.subjects || {}, 'educationIndex.subjects'],
      [KNOWLEDGE_CATEGORIES, dict.knowledgeIndex?.categories || {}, 'knowledgeIndex.categories'],
      [FAMILY_CATEGORIES, dict.familyIndex?.categories || {}, 'familyIndex.categories'],
    ]) {
      for (const c of list) {
        const item = holder[c.id];
        if (!item?.name || !item?.tagline) errors.push(`${name}.${field}.${c.id} 缺 name 或 tagline`);
      }
    }
    for (const id of Object.keys(dict.learnIndex?.centers || {})) {
      const c = dict.learnIndex.centers[id];
      if (!c?.name || !c?.tagline) errors.push(`${name}.learnIndex.centers.${id} 缺 name 或 tagline`);
      if (!Array.isArray(c?.points) || c.points.length < 2) errors.push(`${name}.learnIndex.centers.${id} 说明少于 2 条`);
    }
    for (const t of CODING_PLAN) {
      if (!dict.educationIndex?.codingTracks?.[t.id]) errors.push(`${name}.educationIndex.codingTracks 缺少 ${t.id}`);
    }
    for (const f of FAMILY_FUTURE) {
      if (!dict.familyIndex?.future?.[f.id]) errors.push(`${name}.familyIndex.future 缺少 ${f.id}`);
    }
  }
}

// 4. 构建产物校验（可选）
if (exists('dist')) {
  const expected = [];
  for (const lang of ['zh', 'en']) {
    const pre = lang === 'zh' ? 'dist/zh/' : 'dist/';
    expected.push(`${pre}index.html`);
    for (const t of tools) expected.push(`${pre}tools/${t.slug}/index.html`);
  }
  for (const p of expected) if (!exists(p)) errors.push(`构建产物缺失: ${p}`);
  for (const p of ['dist/index.html', 'dist/sitemap.xml', 'dist/robots.txt', 'dist/_headers', 'dist/favicon.svg']) {
    if (!exists(p)) errors.push(`构建产物缺失: ${p}`);
  }
}

console.log(`工具数: ${tools.length} | Astro 文件: ${astroFiles.length} | 图标: ${Object.keys(icons).length} | 使用的图标: ${usedIcons.size}`);
if (warnings.length) { console.log('\n警告:'); warnings.forEach((w) => console.log('  - ' + w)); }
if (errors.length) { console.log('\n错误:'); errors.forEach((e) => console.log('  - ' + e)); process.exitCode = 1; }
else console.log('\n✓ 项目完整性检查通过');

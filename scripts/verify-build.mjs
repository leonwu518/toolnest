/**
 * 构建产物静态校验：SEO 元信息、双语链接、结构化数据、页面完整性
 * 用法：npm run verify（需先 npm run build）
 */
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const errors = [];
const read = (p) => fs.readFileSync(path.join(DIST, p), 'utf8');

if (!fs.existsSync(DIST)) {
  console.error('dist 不存在，请先运行 npm run build');
  process.exit(1);
}

const { tools } = await import('../src/data/tools.js');
const { activeCategories } = await import('../src/data/categories.js');
const { liveCalculators, plannedCalculators } = await import('../src/data/finance.js');
const { liveCalculators: ssCalculators } = await import('../src/data/social-security/calculators.js');
const { SOFTWARE, SOFTWARE_CATEGORIES, activeSoftwareCategories } = await import('../src/data/software.js');
const { liveGames, plannedGames } = await import('../src/data/games.js');
const { isEnabled } = await import('../src/config/features.js');
const { toolCount, softwareCount } = await import('../src/lib/counts.js');
const STATIC_PAGES = ['about', 'contact', 'privacy', 'terms', 'suggest', 'changelog', 'data', 'feedback'];

const htmlFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(DIST, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel);
    else if (e.name === 'index.html') htmlFiles.push(rel.replace(/\\/g, '/'));
  }
})('.');

let checked = 0;
for (const file of htmlFiles) {
  const html = read(file);
  const rel = file.replace(/(^|\/)index\.html$/, '').replace(/^\.\//, '');
  const url = rel ? `/${rel.replace(/\/+$/, '')}/` : '/';
  /* 默认语言 en 在根目录，zh 在 /zh/；根首页也是完整页面，同样参与 SEO 校验 */
  const lang = url.startsWith('/zh/') ? 'zh' : 'en';
  const isTool = /\/tools\/[^/]+\/$/.test(url);
  const finSlug = /^\/finance\/([^/]+)\/$/.exec(url)?.[1] || '';
  const isFinanceIndex = /^\/finance\/$/.test(url);
  const isFinanceCalc = liveCalculators.some((c) => c.slug === finSlug);
  const swSlug = /^\/software\/([^/]+)\/$/.exec(url)?.[1] || '';
  const isSoftwareDetail = SOFTWARE.some((x) => x.slug === swSlug);
  const isSoftwareCategory = activeSoftwareCategories.some((x) => x.id === swSlug);
  const ssSlug = /^\/social-security\/([^/]+)\/$/.exec(url)?.[1] || '';
  const isSsCalc = ssCalculators.some((c) => c.slug === ssSlug);
  const isSsIndex = /^\/social-security\/$/.test(url);
  const isSsGuides = /^\/social-security\/guides\/$/.test(url);
  const gameSlug = /^\/games\/([^/]+)\/$/.exec(url)?.[1] || '';
  const puzzleSlug = /^\/games\/puzzle-games\/([^/]+)\/$/.exec(url)?.[1] || '';
  const boardGame = liveGames.find((g) => g.slug === gameSlug && g.category !== 'puzzle');
  const puzzleGame = liveGames.find((g) => g.slug === puzzleSlug && g.category === 'puzzle');
  const gameMeta = boardGame || puzzleGame;
  const isGameDetail = Boolean(gameMeta);
  const isGamesIndex = /^\/games\/$/.test(url);
  const isGamesOverview = /^\/games\/board-games\/$/.test(url);
  const isPuzzleGamesIndex = /^\/games\/puzzle-games\/$/.test(url);
  const isGamesPage = isGamesIndex || isGamesOverview || isPuzzleGamesIndex || isGameDetail;
  /* Learn 板块：总入口、教育中心、知识分享、家庭教育（coding 有自己的路径前缀，单独判断） */
  const isLearnIndex = /^\/learn\/$/.test(url);
  const isLearnEducation = /^\/learn\/education\/$/.test(url);
  const isLearnSection = /^\/learn\/(knowledge|family)\/$/.test(url);
  const isLearnPage = isLearnIndex || isLearnEducation || isLearnSection;
  const tag = url;

  /* 首页顶栏下拉：菜单必须覆盖 /tools/ 上能看到的每一个工具和分类。
   * 少一个工具，用户只能去搜索页碰运气；多一条不存在的链接，点进去就是 404。 */
  if (url === '/' || url === '/zh/') {
    const pre = lang === 'zh' ? '/zh' : '';
    const navHtml = /<nav class="main-nav"[\s\S]*?<\/nav>/.exec(html)?.[0] || '';
    if (!navHtml.includes('nav-mega')) errors.push(`${tag} 顶栏缺少「全部工具」mega 菜单`);
    for (const t of tools) {
      if (!navHtml.includes(`href="${pre}/tools/${t.slug}/"`)) errors.push(`${tag} 顶栏菜单缺少工具 ${t.slug}`);
    }
    for (const c of activeCategories) {
      if (!navHtml.includes(`href="${pre}/category/${c.id}/"`)) errors.push(`${tag} 顶栏菜单缺少分类 ${c.id}`);
    }
    for (const m of navHtml.matchAll(/href="(\/(?:zh\/)?[^"#?]*)"/g)) {
      const target = m[1].replace(/^\//, '');
      if (target && !fs.existsSync(path.join(DIST, target, 'index.html'))) {
        errors.push(`${tag} 顶栏菜单指向不存在的页面: ${m[1]}`);
      }
    }
  }

  const has = (re) => re.test(html);
  if (!has(/<title>[^<]+<\/title>/)) errors.push(`${tag} 缺少 title`);
  if (!has(/<meta name="description" content="[^"]{20,}"/)) errors.push(`${tag} 缺少有效 description`);
  if (!has(/<link rel="canonical" href="https?:\/\/[^"]+"/)) errors.push(`${tag} 缺少 canonical`);
  for (const l of ['zh-CN', 'en', 'x-default']) {
    if (!has(new RegExp(`hreflang="${l}"`))) errors.push(`${tag} 缺少 hreflang=${l}`);
  }
  if (!has(/<html lang="(zh-CN|en)"/)) errors.push(`${tag} 缺少 html lang`);
  if (!has(new RegExp(`<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}"`))) errors.push(`${tag} html lang 与路由语言不符`);

  /* canonical 必须自指（不跨语言），hreflang 中英互指同一相对路径 */
  const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] || '';
  if (!canonical.endsWith(url)) errors.push(`${tag} canonical 未自指: ${canonical}`);
  const altHref = (l) => new RegExp(`hreflang="${l}" href="([^"]+)"`).exec(html)?.[1] || '';
  const expectedZh = lang === 'zh' ? url : '/zh' + url;
  const expectedEn = lang === 'en' ? url : (url.replace(/^\/zh/, '') || '/');
  if (!altHref('zh-CN').endsWith(expectedZh)) errors.push(`${tag} hreflang zh-CN 未指向中文对应页: ${altHref('zh-CN')}`);
  if (!altHref('en').endsWith(expectedEn)) errors.push(`${tag} hreflang en 未指向英文对应页: ${altHref('en')}`);

  if (!has(/data-ui="[^"]+"/)) errors.push(`${tag} 缺少客户端文案注入`);
  if (!has(/id="tool-index"/)) errors.push(`${tag} 缺少搜索索引`);
  if (/>undefined</.test(html) || />\s*NaN\s*</.test(html)) errors.push(`${tag} 页面出现 undefined / NaN 文本（i18n 键可能缺失）`);

  if (isTool) {
    const h1count = (html.match(/<h1[ >]/g) || []).length;
    if (h1count !== 1) errors.push(`${tag} H1 数量应为 1，实际 ${h1count}`);
    if (!has(/application\/ld\+json/)) errors.push(`${tag} 缺少 JSON-LD`);
    if (!html.includes('SoftwareApplication') || !html.includes('FAQPage')) errors.push(`${tag} 结构化数据不完整`);
    if ((html.match(/class="faq-item"/g) || []).length < 3) errors.push(`${tag} FAQ 少于 3 条`);
    if ((html.match(/class="howto-list"/g) || []).length !== 1) errors.push(`${tag} 缺少使用说明`);
    if ((html.match(/class="related-item"/g) || []).length < 3) errors.push(`${tag} 相关工具内链不足`);
    if (!html.includes('data-action="favorite"')) errors.push(`${tag} 缺少收藏按钮`);
    if (!html.includes('data-role="error"')) errors.push(`${tag} 缺少错误提示区`);
    if (!html.includes('data-tool="')) errors.push(`${tag} 缺少工具脚本标记`);
  }

  if (isFinanceCalc) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 财务计算器 H1 数量应为 1`);
    /* 计算工具用 WebApplication，不是 SoftwareApplication */
    if (!html.includes('"@type":"WebApplication"')) errors.push(`${tag} 缺少 WebApplication 结构化数据`);
    if (!html.includes('"applicationCategory":"FinanceApplication"')) errors.push(`${tag} 结构化数据类别应为 FinanceApplication`);
    if (!html.includes('FAQPage')) errors.push(`${tag} 缺少 FAQPage 结构化数据`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} 缺少 BreadcrumbList 结构化数据`);
    const faqCount = (html.match(/"@type":"Question"/g) || []).length;
    if (faqCount < 3) errors.push(`${tag} FAQ 少于 3 条（${faqCount}）`);
    /* 只给数字不讲依据的页面不要上线 */
    if (!html.includes('fin-disclaimer')) errors.push(`${tag} 缺少免责说明`);
    if (!html.includes('fin-formula')) errors.push(`${tag} 缺少公式说明`);
    /* 计算器不收集任何输入：表单不得有 action */
    if (/<form[^>]+action=/.test(html)) errors.push(`${tag} 计算器表单不应有 action（输入不得外发）`);
  }
  if (isFinanceIndex) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 财务栏目页 H1 数量应为 1`);
    if (!html.includes('CollectionPage')) errors.push(`${tag} 缺少 CollectionPage 结构化数据`);
    if (!html.includes('"@type":"ItemList"')) errors.push(`${tag} 缺少 ItemList 结构化数据`);
  }
  if (isSsCalc) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 社保计算器 H1 数量应为 1`);
    if (!html.includes('"@type":"WebApplication"')) errors.push(`${tag} 缺少 WebApplication 结构化数据`);
    /* 政策规则查询工具用 ReferenceApplication，不是 FinanceApplication：
     * 这些页面不算钱，算年限和年龄，标成金融应用会让结构化数据类型失真 */
    if (!html.includes('"applicationCategory":"ReferenceApplication"')) errors.push(`${tag} 结构化数据类别应为 ReferenceApplication`);
    if (!html.includes('FAQPage')) errors.push(`${tag} 缺少 FAQPage 结构化数据`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} 缺少 BreadcrumbList 结构化数据`);
    const faqCount = (html.match(/"@type":"Question"/g) || []).length;
    if (faqCount < 3) errors.push(`${tag} FAQ 少于 3 条（${faqCount}）`);
    if (!html.includes('fin-disclaimer')) errors.push(`${tag} 缺少免责说明`);
    if (!html.includes('fin-formula')) errors.push(`${tag} 缺少公式说明`);
    /* 社保页面的可信度全在出处：必须渲染出政策依据区与原文链接 */
    if (!html.includes('id="policy-sources"')) errors.push(`${tag} 缺少政策依据区块`);
    if (!html.includes('gov.cn')) errors.push(`${tag} 政策依据里没有任何政府域名来源`);
    if (/<form[^>]+action=/.test(html)) errors.push(`${tag} 计算器表单不应有 action（输入不得外发）`);
    /* 输入绝不外发：页面不得引用任何 fetch / XHR 到外部域名 */
    if (/fetch\(\s*['"]https?:/.test(html)) errors.push(`${tag} 页面脚本里有外发请求`);
  }
  if (isSsIndex) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 社保栏目页 H1 数量应为 1`);
    if (!html.includes('CollectionPage')) errors.push(`${tag} 缺少 CollectionPage 结构化数据`);
    if (!html.includes('"@type":"ItemList"')) errors.push(`${tag} 缺少 ItemList 结构化数据`);
  }
  if (isSsGuides) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 指南页 H1 数量应为 1`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} 指南页缺少 BreadcrumbList`);
    if ((html.match(/<h2[ >]/g) || []).length < 3) errors.push(`${tag} 指南页正文少于 3 节`);
  }
  if (isLearnPage) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} Learn 页 H1 数量应为 1`);
    if (!html.includes('CollectionPage')) errors.push(`${tag} Learn 页缺少 CollectionPage 结构化数据`);
    if (!html.includes('"@type":"ItemList"')) errors.push(`${tag} Learn 页缺少 ItemList 结构化数据`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} Learn 页缺少 BreadcrumbList 结构化数据`);
    /* 内部链接必须落在真实产物上：未开放的分类若被写成链接就是死链 */
    for (const m of html.matchAll(/href="(\/(?:zh\/)?learn\/[^"#?]*)"/g)) {
      const target = m[1].replace(/^\//, '');
      if (!fs.existsSync(path.join(DIST, target, 'index.html'))) {
        errors.push(`${tag} 出现指向不存在页面的 Learn 链接: /${target}`);
      }
    }
  }
  if (isSoftwareDetail) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 软件详情页 H1 数量应为 1`);
    /* 图标：用了官方图就必须本地托管、产物里真的存在、且不带滤镜（商标图形不得改色） */
    const iconSrc = SOFTWARE.find((x) => x.slug === swSlug)?.logo?.src;
    if (iconSrc) {
      if (!html.includes(`src="${iconSrc}"`)) errors.push(`${tag} 未渲染官方图标 ${iconSrc}`);
      if (!fs.existsSync(path.join(DIST, iconSrc.replace(/^\//, '')))) errors.push(`${tag} 图标未复制到产物：${iconSrc}`);
      /* 只查图标自身的内联样式，避免误伤页面里正常的 CSS filter */
      for (const m of html.matchAll(/<img[^>]*software-logos[^>]*>/g)) {
        if (/filter|grayscale/.test(m[0])) errors.push(`${tag} 图标被加了滤镜，商标图形不得改色`);
      }
    }
    if (!html.includes('sw-logo-notice')) errors.push(`${tag} 缺少图标归属声明`);    if (!html.includes('SoftwareApplication')) errors.push(`${tag} 缺少 SoftwareApplication 结构化数据`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} 缺少 BreadcrumbList 结构化数据`);
    if ((html.match(/class="sw-card"/g) || []).length < 3) errors.push(`${tag} 相关软件内链少于 3 条`);
    if (!/rel="noopener nofollow"/.test(html)) errors.push(`${tag} 官方外链缺少 rel="noopener nofollow"`);
    /* 版权与安全：本站不托管安装包，页面里不能出现直接指向安装文件的链接 */
    if (/\.(exe|msi|dmg|pkg|zip|7z|deb|rpm)(\?|"|')/i.test(html)) errors.push(`${tag} 出现安装包直链（应只跳转官方页面）`);
  }
  if (isSoftwareCategory) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 软件分类页 H1 数量应为 1`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} 缺少 BreadcrumbList 结构化数据`);
    if ((html.match(/class="sw-card"/g) || []).length < 1) errors.push(`${tag} 空分类页不应生成`);
  }
  if (isGamesPage) {
    if ((html.match(/<h1[ >]/g) || []).length !== 1) errors.push(`${tag} 游戏页 H1 数量应为 1`);
    if (!html.includes('BreadcrumbList')) errors.push(`${tag} 游戏页缺少 BreadcrumbList 结构化数据`);
    if (!html.includes('application/ld+json')) errors.push(`${tag} 游戏页缺少 JSON-LD`);
    /* 游戏不收集任何输入，不得有外发表单或外发请求 */
    if (/<form[^>]+action=/.test(html)) errors.push(`${tag} 游戏页不应有外发表单`);
    if (/fetch\(\s*['"]https?:/.test(html)) errors.push(`${tag} 游戏页脚本里有外发请求`);
    if (isGameDetail) {
      if (!html.includes('GameApplication')) errors.push(`${tag} 游戏详情缺少 GameApplication 结构化数据`);
      if (!html.includes('FAQPage')) errors.push(`${tag} 游戏详情缺少 FAQPage 结构化数据`);
      if (!html.includes('HowTo')) errors.push(`${tag} 游戏详情缺少 HowTo 结构化数据`);
      const faqCount = (html.match(/"@type":"Question"/g) || []).length;
      if (faqCount < 3) errors.push(`${tag} 游戏 FAQ 少于 3 条（${faqCount}）`);
      if (gameMeta.category === 'puzzle') {
        if (!html.includes('data-role="app"')) errors.push(`${tag} 益智游戏缺少游戏容器`);
        if (!html.includes('data-role="board"')) errors.push(`${tag} 益智游戏缺少棋盘容器`);
      } else {
        if (!html.includes('data-role="board"')) errors.push(`${tag} 游戏详情缺少棋盘容器`);
        if (!html.includes('data-role="move-list"')) errors.push(`${tag} 游戏详情缺少棋谱区`);
      }
    }
  }
  checked++;
}

/* 反馈系统静态校验：混淆邮箱 / honeypot / 工具页入口 */
const allPages = htmlFiles.map((f) => ({ file: f, html: read(f) }));
for (const { file, html } of allPages) {
  if (/hello@toolwild\.com/i.test(html)) errors.push(`${file} 出现明文邮箱 hello@toolwild.com`);
  if (!html.includes('id="mailLink"')) errors.push(`${file} 页脚缺少混淆邮箱入口`);
  if (!html.includes('hello [at] toolwild [dot] com')) errors.push(`${file} 页脚缺少混淆邮箱文本`);
  const u = '/' + file;
  if (/\/tools\/[^/]+\/index\.html$/.test(u)) {
    if (!html.includes('data-role="tool-feedback"')) errors.push(`${file} 工具页缺少反馈按钮`);
    if (!html.includes('/feedback/?from=')) errors.push(`${file} 工具页反馈按钮缺少 from 参数`);
  }
}
for (const p of ['feedback/index.html', 'zh/feedback/index.html']) {
  if (!fs.existsSync(path.join(DIST, p))) { errors.push(`缺少产物: ${p}`); continue; }
  const html = read(p);
  for (const field of ['_gotcha', '_subject', '_next', 'message', 'contact']) {
    if (!html.includes(`name="${field}"`)) errors.push(`${p} 表单缺少字段 ${field}`);
  }
  if (!/method="POST"/.test(html)) errors.push(`${p} 表单不是 POST 提交`);
  if (!html.includes('data-role="feedback-form"')) errors.push(`${p} 缺少反馈表单`);
}

// 必备页面与资源（en 在根目录，zh 在 zh/ 下）
const required = ['index.html', 'robots.txt', 'sitemap.xml', '_headers', '_redirects', 'favicon.svg'];
for (const lang of ['zh', 'en']) {
  const pre = lang === 'zh' ? 'zh/' : '';
  required.push(`${pre}index.html`, `${pre}tools/index.html`);
  for (const t of tools) required.push(`${pre}tools/${t.slug}/index.html`);
  for (const c of activeCategories) required.push(`${pre}category/${c.id}/index.html`);
  for (const p of STATIC_PAGES) required.push(`${pre}${p}/index.html`);
  required.push(`${pre}finance/index.html`);
  for (const c of liveCalculators) required.push(`${pre}finance/${c.slug}/index.html`);
  if (isEnabled('socialSecurity')) {
    required.push(`${pre}social-security/index.html`, `${pre}social-security/guides/index.html`);
    for (const c of ssCalculators) required.push(`${pre}social-security/${c.slug}/index.html`);
  }
  if (isEnabled('software')) {
    required.push(`${pre}software/index.html`);
    for (const s of SOFTWARE) required.push(`${pre}software/${s.slug}/index.html`);
    for (const c of activeSoftwareCategories) required.push(`${pre}software/${c.id}/index.html`);
  }
  if (isEnabled('myLinks')) required.push(`${pre}my-links/index.html`);
  if (isEnabled('learn')) {
    for (const p of ['learn', 'learn/education', 'learn/knowledge', 'learn/family']) {
      required.push(`${pre}${p}/index.html`);
    }
  }
  if (isEnabled('games')) {
    required.push(`${pre}games/index.html`, `${pre}games/board-games/index.html`, `${pre}games/puzzle-games/index.html`);
    for (const g of liveGames) {
      required.push(g.category === 'puzzle'
        ? `${pre}games/puzzle-games/${g.slug}/index.html`
        : `${pre}games/${g.slug}/index.html`);
    }
  }
}
for (const p of required) if (!fs.existsSync(path.join(DIST, p))) errors.push(`缺少产物: ${p}`);

// sitemap / robots
const sitemap = read('sitemap.xml');
const sitemapUrls = (sitemap.match(/<loc>/g) || []).length;
const finPageCount = isEnabled('finance') ? 1 + liveCalculators.length : 0;
const swPageCount = isEnabled('software') ? 1 + SOFTWARE.length + activeSoftwareCategories.length : 0;
const ssPageCount = isEnabled('socialSecurity') ? 2 + ssCalculators.length : 0;
/* 棋类：栏目首页 + 总览页 + 已发布游戏（planned 不生成、不进 sitemap） */
const gamesPageCount = isEnabled('games') ? 3 + liveGames.length : 0;
const myLinksPageCount = isEnabled('myLinks') ? 1 : 0;
/* Coding 编程教育栏目：阶段一只有栏目首页一条。 */
const codingPageCount = isEnabled('coding') ? 1 : 0;
/* Learn 板块：总入口 + 教育中心 + 知识分享 + 家庭教育 */
const learnPageCount = isEnabled('learn') ? 4 : 0;
const expectedUrls = 2 * (1 + 1 + tools.length + activeCategories.length + STATIC_PAGES.length + finPageCount + swPageCount + ssPageCount + gamesPageCount + myLinksPageCount + codingPageCount + learnPageCount);
if (sitemapUrls !== expectedUrls) errors.push(`sitemap URL 数应为 ${expectedUrls}，实际 ${sitemapUrls}`);
if (sitemap.includes('/en/')) errors.push('sitemap 仍包含 /en/ URL');
const loc = (u) => `<loc>https://www.toolwild.com${u}</loc>`;
if (!sitemap.includes(loc('/'))) errors.push('sitemap 缺少根路径英文首页');
if (!sitemap.includes(loc('/zh/'))) errors.push('sitemap 缺少 /zh/ 中文首页');
if (!sitemap.includes(loc('/feedback/'))) errors.push('sitemap 缺少 /feedback/');
if (!sitemap.includes(loc('/zh/feedback/'))) errors.push('sitemap 缺少 /zh/feedback/');
for (const t of tools) {
  if (!sitemap.includes(loc(`/tools/${t.slug}/`))) errors.push(`sitemap 缺少 /tools/${t.slug}/`);
  if (!sitemap.includes(loc(`/zh/tools/${t.slug}/`))) errors.push(`sitemap 缺少 /zh/tools/${t.slug}/`);
}
for (const l of ['', 'zh/']) {
  if (!sitemap.includes(loc(`/${l}finance/`))) errors.push(`sitemap 缺少 /${l}finance/`);
  for (const c of liveCalculators) {
    if (!sitemap.includes(loc(`/${l}finance/${c.slug}/`))) errors.push(`sitemap 缺少 /${l}finance/${c.slug}/`);
  }
}
for (const l of ['', 'zh/']) {
  if (!sitemap.includes(loc(`/${l}social-security/`))) errors.push(`sitemap 缺少 /${l}social-security/`);
  if (!sitemap.includes(loc(`/${l}social-security/guides/`))) errors.push(`sitemap 缺少 /${l}social-security/guides/`);
  for (const c of ssCalculators) {
    if (!sitemap.includes(loc(`/${l}social-security/${c.slug}/`))) errors.push(`sitemap 缺少 /${l}social-security/${c.slug}/`);
  }
}
/* planned 的计算器不得出现在 sitemap，也不得生成页面 */
for (const c of plannedCalculators) {
  if (sitemap.includes(loc(`/finance/${c.slug}/`))) errors.push(`未发布的计算器 ${c.slug} 出现在 sitemap`);
  for (const pre of ['', 'zh/']) {
    if (fs.existsSync(path.join(DIST, `${pre}finance/${c.slug}/index.html`))) errors.push(`未发布的计算器 ${c.slug} 生成了页面（${pre}finance/）`);
  }
}
if (isEnabled('myLinks')) {
  for (const pre of ['', 'zh/']) {
    if (!sitemap.includes(loc(`/${pre}my-links/`))) errors.push(`sitemap 缺少 /${pre}my-links/`);
  }
}
if (isEnabled('coding')) {
  for (const pre of ['', 'zh/']) {
    if (!sitemap.includes(loc(`/${pre}learn/education/coding/`))) errors.push(`sitemap 缺少 /${pre}learn/education/coding/`);
  }
}
if (isEnabled('learn')) {
  for (const pre of ['', 'zh/']) {
    for (const p of ['learn', 'learn/education', 'learn/knowledge', 'learn/family']) {
      if (!sitemap.includes(loc(`/${pre}${p}/`))) errors.push(`sitemap 缺少 /${pre}${p}/`);
    }
  }
}
if (isEnabled('games')) {
  for (const pre of ['', 'zh/']) {
    if (!sitemap.includes(loc(`/${pre}games/`))) errors.push(`sitemap 缺少 /${pre}games/`);
    if (!sitemap.includes(loc(`/${pre}games/board-games/`))) errors.push(`sitemap 缺少 /${pre}games/board-games/`);
    if (!sitemap.includes(loc(`/${pre}games/puzzle-games/`))) errors.push(`sitemap 缺少 /${pre}games/puzzle-games/`);
    for (const g of liveGames) {
      const p = g.category === 'puzzle' ? `/${pre}games/puzzle-games/${g.slug}/` : `/${pre}games/${g.slug}/`;
      if (!sitemap.includes(loc(p))) errors.push(`sitemap 缺少 ${p}`);
    }
  }
}
/* planned 游戏不得进 sitemap，也不得生成页面 */
for (const g of plannedGames) {
  const rel = g.category === 'puzzle' ? `games/puzzle-games/${g.slug}` : `games/${g.slug}`;
  for (const pre of ['', 'zh/']) {
    if (sitemap.includes(loc(`/${pre}${rel}/`))) errors.push(`未发布的游戏 ${g.slug} 出现在 sitemap`);
    if (fs.existsSync(path.join(DIST, `${pre}${rel}/index.html`))) errors.push(`未发布的游戏 ${g.slug} 生成了页面`);
  }
}
if (isEnabled('software')) {
  if (!sitemap.includes(loc('/software/'))) errors.push('sitemap 缺少 /software/');
  if (!sitemap.includes(loc('/zh/software/'))) errors.push('sitemap 缺少 /zh/software/');
  for (const x of SOFTWARE) {
    if (!sitemap.includes(loc(`/software/${x.slug}/`))) errors.push(`sitemap 缺少 /software/${x.slug}/`);
    if (!sitemap.includes(loc(`/zh/software/${x.slug}/`))) errors.push(`sitemap 缺少 /zh/software/${x.slug}/`);
  }
  for (const c of activeSoftwareCategories) {
    if (!sitemap.includes(loc(`/software/${c.id}/`))) errors.push(`sitemap 缺少软件分类 /software/${c.id}/`);
  }
  /* 没有软件的分类不得出现在 sitemap，也不得生成页面 */
  for (const c of SOFTWARE_CATEGORIES) {
    if (activeSoftwareCategories.some((x) => x.id === c.id)) continue;
    if (sitemap.includes(loc(`/software/${c.id}/`))) errors.push(`空分类 ${c.id} 出现在 sitemap`);
    for (const pre of ['', 'zh/']) {
      if (fs.existsSync(path.join(DIST, `${pre}software/${c.id}/index.html`))) errors.push(`空分类 ${c.id} 生成了页面（${pre}software/${c.id}/）`);
    }
  }
}
if ((sitemap.match(/xhtml:link rel="alternate"/g) || []).length < expectedUrls * 3) errors.push('sitemap 缺少 hreflang 声明');

/* 首页统计数字必须与数据一致：新模块上线后忘同步计数，访客看到的就是过时信息。
 * 口径来自 src/lib/counts.js，与文案里的 {TOOL_COUNT} 同源。 */
for (const pre of ['', 'zh/']) {
  const home = read(`${pre}index.html`);
  const statsBlock = (home.match(/<div class="hero-stats">([\s\S]*?)<\/div>/) || [])[1] || '';
  if (!statsBlock) { errors.push(`${pre}index.html 缺少首页统计区`); continue; }
  const nums = [...statsBlock.matchAll(/>\s*(\d+)\s/g)].map((m) => Number(m[1]));
  if (!nums.includes(toolCount)) errors.push(`${pre}index.html 首页工具数未与数据一致（应为 ${toolCount}，实际 ${nums.join('/') || '无'}）`);
  if (softwareCount > 0 && !nums.includes(softwareCount)) errors.push(`${pre}index.html 首页软件数未与数据一致（应为 ${softwareCount}，实际 ${nums.join('/') || '无'}）`);
  /* 正文里的 {TOOL_COUNT} 也必须替换成同一数字，不能残留占位符或旧数字 */
  if (home.includes('{TOOL_COUNT}')) errors.push(`${pre}index.html 残留未替换的 {TOOL_COUNT}`);
}

/* hreflang 集群自检：每条 URL 的 en/zh-CN 必须互指同一页面，x-default 必须等于该页英文版。
 * 早期版本把 x-default 统一写成首页，导致每条 URL 都对首页「单向声明」，集群回指断裂，hreflang 会被整体忽略。 */
const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
for (const e of entries) {
  const u = e.match(/<loc>([^<]+)<\/loc>/)[1];
  const alt = Object.fromEntries([...e.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((a) => [a[1], a[2]]));
  const p = new URL(u).pathname;
  const isZh = p === '/zh/' || p.startsWith('/zh/');
  const enUrl = isZh ? `https://www.toolwild.com${p.replace(/^\/zh/, '') || '/'}` : u;
  const zhUrl = isZh ? u : `https://www.toolwild.com/zh${p}`;
  if (alt['en'] !== enUrl) errors.push(`hreflang en 指向错误: ${u} → ${alt['en']}`);
  if (alt['zh-CN'] !== zhUrl) errors.push(`hreflang zh-CN 指向错误: ${u} → ${alt['zh-CN']}`);
  if (alt['x-default'] !== enUrl) errors.push(`hreflang x-default 应指向英文版: ${u} → ${alt['x-default']}`);
  const lm = e.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
  if (!lm || !/^\d{4}-\d{2}-\d{2}$/.test(lm)) errors.push(`lastmod 格式错误: ${u} → ${lm}`);
  // 站点按中国时区发布，日期比较也用同一时区，避免 UTC 跨日误判
  else if (lm > new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())) {
    errors.push(`lastmod 为未来日期: ${u} → ${lm}`);
  }
}
const distinctLastmod = new Set(entries.map((e) => e.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]));
if (distinctLastmod.size === 1) errors.push('所有页面 lastmod 相同（疑似使用构建日期，应改为按内容修订日期）');

/* 页面级 hreflang 必须与 sitemap 一致（同一套 seoLinks 生成，防止两处漂移） */
const samplePages = ['tools/word-counter/index.html', 'zh/tools/word-counter/index.html', 'index.html', 'zh/index.html'];
for (const p of samplePages) {
  const html = read(p);
  const pth = '/' + p.replace(/index\.html$/, '');
  const isZh = p.startsWith('zh/');
  const enUrl = isZh ? `https://www.toolwild.com${pth.replace(/^\/zh\//, '/')}` : `https://www.toolwild.com${pth}`;
  if (!html.includes(`hreflang="x-default" href="${enUrl}"`)) errors.push(`${p} 的 x-default 未指向本页英文版`);
}
const robots = read('robots.txt');
if (!robots.includes('Sitemap:') || !robots.includes('Allow: /')) errors.push('robots.txt 内容不完整');

/* 旧 /en URL 必须有 301 兜底（归一到根目录英文页） */
const redirects = read('_redirects');
if (!/^\/en\/\*\s+\/:splat\s+301$/m.test(redirects)) errors.push('_redirects 缺少 /en/* → /:splat 301');
if (!/^\/en\s+\/\s+301$/m.test(redirects)) errors.push('_redirects 缺少 /en → / 301');

/* CSS 变量守卫：var(--x) 既没定义、又没写兜底值时，浏览器会丢掉整条声明。
 * 典型故障是「激活态按钮白底白字直接看不见」（--primary / --surface 曾如此），
 * 构建、SEO 校验全绿，靠肉眼才发现。这里在源码层面拦住。 */
{
  const files = [];
  (function walkSrc(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') walkSrc(p); continue; }
      if (/\.(css|astro|js|html|svg)$/.test(e.name)) files.push(p);
    }
  })('src');
  const defs = new Set();
  const uses = new Map();
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    /* 定义形式：CSS 的 `--x:`、JS 对象里的 `'--x':`、以及 setProperty('--x', …) */
    for (const m of txt.matchAll(/(?:^|[\s{;,'"`])(--[a-zA-Z0-9_-]+)\s*:/gm)) defs.add(m[1]);
    for (const m of txt.matchAll(/setProperty\(\s*['"`](--[a-zA-Z0-9_-]+)['"`]/g)) defs.add(m[1]);
    for (const m of txt.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(,)?/g)) {
      if (m[2]) continue; // 有兜底值，缺定义也不会失效
      if (!uses.has(m[1])) uses.set(m[1], f);
    }
  }
  for (const [name, f] of uses) {
    if (!defs.has(name)) errors.push(`CSS 变量 ${name} 未定义且没有兜底值（${f}）`);
  }
}

/* 计数文案守卫：带 data-template 的计数（「共 28 个工具」「8 款」…）首屏由服务端渲染、
 * 之后由脚本改写。历史故障是脚本里多加了一次正则替换，把「个工具」整段吃掉，
 * 页面只剩「共 4」。这里比对模板与首屏文本的骨架（去掉数字与 {n}）是否一致。 */
for (const file of htmlFiles) {
  const html = read(file);
  for (const m of html.matchAll(/<([a-z]+)\b([^>]*data-template="([^"]*)"[^>]*)>([\s\S]*?)<\/\1>/g)) {
    const tpl = m[3];
    if (!tpl.includes('{n}')) continue;
    const text = m[4].replace(/<[^>]*>/g, '').trim();
    const skel = (s) => s.replace(/\{n\}/g, '').replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
    if (skel(tpl) !== skel(text)) errors.push(`${file} 计数文案被改坏：「${text}」对不上模板「${tpl}」`);
  }
}

/* 标签闭合守卫：Astro 编译器在特定写法下会丢掉 </a>（反馈按钮后直接跟 <div class="content-grid"> 就中招），
 * 浏览器解析时会把后面整块内容「收养」进链接里 —— 结果是一个巨大的虚线胶囊罩住正文，
 * 而且整块内容都成了链接，悬停任一处全篇文字一起加下划线。构建不报错，只能靠肉眼发现。
 * 这里用「不会自动闭合的标签」白名单做栈式校验，专抓这类结构性错误。 */
{
  const STACKABLE = new Set(['a', 'div', 'span', 'section', 'aside', 'article', 'main', 'nav', 'header', 'footer', 'details', 'figure', 'blockquote', 'form', 'ul', 'ol']);
  for (const file of htmlFiles) {
    const html = read(file)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    const stack = [];
    for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g)) {
      const closing = m[1] === '/';
      const tag = m[2].toLowerCase();
      const selfClose = m[3] === '/';
      if (!STACKABLE.has(tag)) continue;
      if (tag === 'a' && !closing && stack.includes('a')) {
        errors.push(`${file} 出现 <a> 嵌套（缺失闭合标签），浏览器会把后续整块内容吞进链接`);
        break;
      }
      if (!closing && !selfClose) stack.push(tag);
      else if (closing) {
        const at = stack.lastIndexOf(tag);
        if (at === -1) { errors.push(`${file} 出现多余的 </${tag}>`); break; }
        if (at !== stack.length - 1) {
          errors.push(`${file} 标签交叉闭合：期望 </${stack[stack.length - 1]}>，实际 </${tag}>`);
          break;
        }
        stack.pop();
      }
    }
    if (stack.length) errors.push(`${file} 有未闭合标签：${stack.slice(-4).join(' > ')}`);
  }
}

// 检查每个工具页引用的 JS chunk 存在
const astroDir = path.join(DIST, '_astro');
const chunks = fs.existsSync(astroDir) ? fs.readdirSync(astroDir) : [];
for (const t of tools) {
  if (!chunks.some((f) => f.startsWith(t.slug + '.'))) errors.push(`缺少工具脚本 chunk: ${t.slug}`);
}

console.log(`校验 HTML 页面 ${checked} 个 | 工具 ${tools.length} 个 | 财务计算器 ${liveCalculators.length} 个 | 软件 ${SOFTWARE.length} 款（${activeSoftwareCategories.length} 个分类）| 社保 ${ssCalculators.length} 个 | Learn ${learnPageCount} 页 | sitemap ${sitemapUrls} 条 URL | JS chunks ${chunks.length} 个`);
if (errors.length) {
  console.log(`\n发现 ${errors.length} 个问题:`);
  [...new Set(errors)].slice(0, 40).forEach((e) => console.log('  - ' + e));
  process.exitCode = 1;
} else {
  console.log('✓ SEO / 双语 / 结构化数据 / 产物完整性校验通过');
}

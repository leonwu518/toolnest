// URL 与站点级工具函数（服务端 / 构建期使用）
export const SITE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.SITE)
  || process.env.SITE_URL
  || 'https://www.toolwild.com';

export const LANGS = ['en', 'zh'];
export const DEFAULT_LANG = 'en';

/* 反馈表单端点：由 Cloudflare Pages / 本地 .env 的 PUBLIC_FORMSPREE_ENDPOINT 注入。
 * 未完成 Formspree 配置时保留占位端点，页面会停用提交并提示改用邮件，避免静默失败。 */
export const FORMSPREE_ENDPOINT = import.meta.env.PUBLIC_FORMSPREE_ENDPOINT || 'https://formspree.io/f/xxxxxxxx';
export const FORMSPREE_CONFIGURED = !/formspree\.io\/f\/x{8}/.test(FORMSPREE_ENDPOINT);

/** 生成带尾斜杠的语言路由：默认语言 en 走根目录，zh 走 /zh/
 * langPath('en', 'tools/word-counter') -> /tools/word-counter/
 * langPath('zh', 'tools/word-counter') -> /zh/tools/word-counter/
 */
export function langPath(lang, rest = '') {
  const clean = String(rest).replace(/^\/+|\/+$/g, '');
  const prefix = lang === 'zh' ? '/zh' : '';
  return clean ? `${prefix}/${clean}/` : `${prefix}/`;
}

export const toolUrl = (lang, slug) => langPath(lang, `tools/${slug}`);
export const financeUrl = (lang) => langPath(lang, 'finance');
export const financeCalculatorUrl = (lang, slug) => langPath(lang, `finance/${slug}`);
export const categoryUrl = (lang, id) => langPath(lang, `category/${id}`);
export const pageUrl = (lang, slug) => langPath(lang, slug);

/* 免费软件模块：/software/、/software/<slug>/、/software/<category>/
 * 详情页与分类页共用同一层路径，靠 getStaticPaths 保证 slug 与分类 id 不冲突。 */
export const softwareUrl = (lang, slug) => langPath(lang, `software/${slug}`);
export const softwareCategoryUrl = (lang, id) => langPath(lang, `software/${id}`);

/* 社保与退休模块：/social-security/、/social-security/<slug>/、/social-security/guides/
 * 中文沿用语站既有的 /zh/ 前缀，不改全站语言路径——那需要 59 条 301 且换不来排名。 */
export const socialSecurityUrl = (lang) => langPath(lang, 'social-security');
export const socialSecurityCalculatorUrl = (lang, slug) => langPath(lang, `social-security/${slug}`);
export const socialSecurityGuidesUrl = (lang) => langPath(lang, 'social-security/guides');

/* 棋类游戏模块：/games/、/games/<slug>/、/games/board-games/
 * 中文沿用语站既有的 /zh/ 前缀。 */
export const gamesUrl = (lang) => langPath(lang, 'games');
export const gameUrl = (lang, slug) => langPath(lang, `games/${slug}`);
export const boardGamesUrl = (lang) => langPath(lang, 'games/board-games');

/* 益智游戏：/games/puzzle-games/ 与 /games/puzzle-games/<slug>/
 * 比棋类多一层分类段，避免和 /games/board-games/ 的总览抢占同一命名空间。 */
export const puzzleGamesUrl = (lang) => langPath(lang, 'games/puzzle-games');
export const puzzleGameUrl = (lang, slug) => langPath(lang, `games/puzzle-games/${slug}`);

/* My Links：个人网址管理器 /my-links/。
 * 只暴露工具页本身；用户收藏永远留在浏览器 IndexedDB，不参与任何静态路由。 */
export const myLinksUrl = (lang) => langPath(lang, 'my-links');

/* Coding & Computer Science 编程教育栏目：/learn/education/coding/。
 * 阶段一只有栏目首页，子页面尚未建立，故只暴露这一条路由。 */
export const codingUrl = (lang) => langPath(lang, 'learn/education/coding');

/* Learn 板块：/learn/ 是总入口，下挂三个二级内容中心。
 * 编程栏目挂教育中心下面，因此 /learn/education/coding/ 与这里是父子关系，
 * 面包屑按 Home → Learn → Education → Coding 一路回指。 */
export const learnUrl = (lang) => langPath(lang, 'learn');
export const learnEducationUrl = (lang) => langPath(lang, 'learn/education');
export const learnKnowledgeUrl = (lang) => langPath(lang, 'learn/knowledge');
export const learnFamilyUrl = (lang) => langPath(lang, 'learn/family');

export function absoluteUrl(path) {
  return new URL(path, SITE).href;
}

/** 当前路径切换语言：/tools/x/ <-> /zh/tools/x/（停留在同一工具页）
 * 同时剥离历史前缀 /en/ 与现行 /zh/，保证旧链接传入也能归一。 */
export function switchLangPath(pathname, targetLang) {
  const clean = String(pathname).replace(/^\/(?:en|zh)(?=\/|$)/, '') || '/';
  const rest = clean === '/' ? '' : clean.replace(/\/+$/, '');
  return langPath(targetLang, rest);
}

/** 生成 canonical + hreflang 标签数据
 * canonical 指向自己（不跨语言）。
 * x-default 必须指向「同一页面」的默认语言版（英文），不能一律指向首页：
 * 集群内每个 URL 都要能互相回指，x-default 指向首页会让该页的 hreflang 集群失效。
 */
export function seoLinks(lang, path) {
  const enPath = absoluteUrl(switchLangPath(path, 'en'));
  return {
    canonical: absoluteUrl(path),
    alternates: [
      { lang: 'en', href: enPath },
      { lang: 'zh-CN', href: absoluteUrl(switchLangPath(path, 'zh')) },
      { lang: 'x-default', href: enPath },
    ],
  };
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

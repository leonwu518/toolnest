import { tools } from '../data/tools.js';
import { activeCategories } from '../data/categories.js';
import { liveCalculators } from '../data/finance.js';
import { SOFTWARE, activeSoftwareCategories } from '../data/software.js';
import { liveCalculators as ssCalculators } from '../data/social-security/calculators.js';
import { liveGames } from '../data/games.js';
import { isEnabled } from '../config/features.js';
import { LANGS, langPath, toolUrl, categoryUrl, financeUrl, financeCalculatorUrl, softwareUrl, softwareCategoryUrl, socialSecurityUrl, socialSecurityCalculatorUrl, socialSecurityGuidesUrl, gamesUrl, gameUrl, boardGamesUrl, puzzleGamesUrl, puzzleGameUrl, myLinksUrl, codingUrl, learnUrl, learnEducationUrl, learnKnowledgeUrl, learnFamilyUrl, pageUrl, absoluteUrl, switchLangPath } from '../lib/site.js';

export const prerender = true;

const STATIC_PAGES = ['about', 'contact', 'privacy', 'terms', 'suggest', 'changelog', 'data', 'feedback'];

/* 站点级「最后一次内容修订」日期：只在真正改动页面内容时手动前移。
 * 不要用构建当天日期——同一批页面每次构建都刷新 lastmod，Google 会判定不可信并整体忽略。 */
const SITE_UPDATED = '2026-12-05';

/* 每个 URL 都给出 zh-CN / en / x-default 三条 hreflang，中英互指同一页面；
 * x-default 指向同一页面的英文版（默认语言），不能统一指向首页，否则集群回指断裂。 */
function alternates(path) {
  return LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l === 'zh' ? 'zh-CN' : l}" href="${absoluteUrl(switchLangPath(path, l))}" />`).join('')
    + `<xhtml:link rel="alternate" hreflang="x-default" href="${absoluteUrl(switchLangPath(path, 'en'))}" />`;
}

function entry(path, { priority = '0.7', changefreq = 'monthly', lastmod = SITE_UPDATED } = {}) {
  return `<url><loc>${absoluteUrl(path)}</loc><lastmod>${lastmod}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority>${alternates(path)}</url>`;
}

export function GET() {
  const urls = [];
  /* 默认语言 en 输出根路径，中文输出 /zh/ 路径，不再产生任何 /en/ URL */
  for (const lang of LANGS) {
    urls.push(entry(langPath(lang), { priority: '1.0', changefreq: 'weekly' }));
    urls.push(entry(langPath(lang, 'tools'), { priority: '0.9', changefreq: 'weekly' }));
    for (const m of tools) urls.push(entry(toolUrl(lang, m.slug), { priority: '0.8', lastmod: m.updatedAt || m.addedAt }));
    for (const c of activeCategories) urls.push(entry(categoryUrl(lang, c.id), { priority: '0.6' }));
    /* 财务计算器：只收录 live 条目；planned 的（养老金等）永远不进 sitemap */
    if (isEnabled('finance')) {
      urls.push(entry(financeUrl(lang), { priority: '0.8', changefreq: 'weekly' }));
      for (const c of liveCalculators) urls.push(entry(financeCalculatorUrl(lang, c.slug), { priority: '0.8' }));
    }
    /* 免费软件模块：开关关闭时整段不输出，避免收录空目录 */
    if (isEnabled('software')) {
      urls.push(entry(langPath(lang, 'software'), { priority: '0.8', changefreq: 'weekly' }));
      for (const s of SOFTWARE) urls.push(entry(softwareUrl(lang, s.slug), { priority: '0.7', lastmod: s.verifiedAt || SITE_UPDATED }));
      for (const c of activeSoftwareCategories) urls.push(entry(softwareCategoryUrl(lang, c.id), { priority: '0.6' }));
    }
    /* 社保与退休：栏目 + 4 个计算器 + 办事指南。开关关闭时整段不输出。 */
    if (isEnabled('socialSecurity')) {
      urls.push(entry(socialSecurityUrl(lang), { priority: '0.8', changefreq: 'weekly' }));
      for (const c of ssCalculators) urls.push(entry(socialSecurityCalculatorUrl(lang, c.slug), { priority: '0.8' }));
      urls.push(entry(socialSecurityGuidesUrl(lang), { priority: '0.6' }));
    }
    /* 游戏：栏目首页 + 棋类总览 + 益智总览 + 已发布游戏。
     * 棋盘游戏在 /games/<slug>/，益智游戏在 /games/puzzle-games/<slug>/，路径按 category 分流。
     * 开关关闭时整段不输出。 */
    if (isEnabled('games')) {
      urls.push(entry(gamesUrl(lang), { priority: '0.8', changefreq: 'weekly' }));
      urls.push(entry(boardGamesUrl(lang), { priority: '0.6' }));
      urls.push(entry(puzzleGamesUrl(lang), { priority: '0.7' }));
      for (const g of liveGames) {
        const url = g.category === 'puzzle' ? puzzleGameUrl(lang, g.slug) : gameUrl(lang, g.slug);
        urls.push(entry(url, { priority: '0.8', lastmod: g.updatedAt }));
      }
    }
    /* My Links 是工具页，本身可收录；私人收藏数据永远不进 sitemap。 */
    if (isEnabled('myLinks')) urls.push(entry(myLinksUrl(lang), { priority: '0.5', changefreq: 'monthly' }));
    /* Learn 板块：总入口 + 三个二级内容中心。
     * 三个中心都写有实质内容（方向说明、收录标准、开放状态），不是占位页，
     * 因此正常收录；尚未开放的学科分类不生成页面，也就没有任何 URL 可收录。 */
    if (isEnabled('learn')) {
      urls.push(entry(learnUrl(lang), { priority: '0.8', changefreq: 'weekly' }));
      urls.push(entry(learnEducationUrl(lang), { priority: '0.7' }));
      urls.push(entry(learnKnowledgeUrl(lang), { priority: '0.6' }));
      urls.push(entry(learnFamilyUrl(lang), { priority: '0.6' }));
    }
    /* Coding 编程教育栏目：挂在教育中心下面，只有栏目首页一条，不收录任何子页面。 */
    if (isEnabled('coding')) urls.push(entry(codingUrl(lang), { priority: '0.6', changefreq: 'monthly' }));
    for (const p of STATIC_PAGES) urls.push(entry(pageUrl(lang, p), { priority: '0.4', changefreq: 'yearly' }));
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

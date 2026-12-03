/* 翻译工具的独立 sitemap：只收录翻译工具页与 Writing & Language 分类页。
 * 主 sitemap 也会包含这两个 URL，独立 sitemap 便于单独提交与观察索引情况。 */
import { LANGS, toolUrl, categoryUrl, absoluteUrl, switchLangPath } from '../lib/site.js';

export const prerender = true;

const UPDATED = '2026-12-04';

function alternates(path) {
  return LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l === 'zh' ? 'zh-CN' : l}" href="${absoluteUrl(switchLangPath(path, l))}" />`).join('')
    + `<xhtml:link rel="alternate" hreflang="x-default" href="${absoluteUrl(switchLangPath(path, 'en'))}" />`;
}

function entry(path, priority) {
  return `<url><loc>${absoluteUrl(path)}</loc><lastmod>${UPDATED}</lastmod><changefreq>weekly</changefreq><priority>${priority}</priority>${alternates(path)}</url>`;
}

export function GET() {
  const urls = [];
  for (const lang of LANGS) {
    urls.push(entry(toolUrl(lang, 'translator'), '0.9'));
    urls.push(entry(categoryUrl(lang, 'writing'), '0.6'));
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

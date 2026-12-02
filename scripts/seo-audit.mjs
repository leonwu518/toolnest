#!/usr/bin/env node
/**
 * ToolWild SEO 检查（周检 / 月报）
 *
 * 用法：
 *   node scripts/seo-audit.mjs              # 周检，输出 reports/seo/weekly-YYYY-MM-DD.md
 *   node scripts/seo-audit.mjs --monthly    # 月报，输出 reports/seo/monthly-YYYY-MM.md
 *
 * 设计原则：
 * 1. 只读。全程仅发 GET / POST 查询类请求，不写生产、不改配置。
 * 2. 不猜。读不到 Google Search Console 数据时，报告中一律标注「未连接」，不填任何估算值。
 * 3. 可对比。每次运行写 snapshot.json 与 history.jsonl，下次运行据此识别「新增页面」。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SITE = (process.env.SEO_SITE || 'https://www.toolwild.com').replace(/\/$/, '');
const HOST = new URL(SITE).host;
const OUT_DIR = path.resolve('reports/seo');
const SNAPSHOT = path.join(OUT_DIR, 'snapshot.json');
const HISTORY = path.join(OUT_DIR, 'history.jsonl');
const GSC_CREDS = process.env.GSC_CREDENTIALS || path.join(OUT_DIR, 'gsc-credentials.json');
const GSC_SITE = process.env.GSC_SITE || 'sc-domain:toolwild.com';
const UA = 'ToolWildSEOAudit/1.0 (read-only; +https://www.toolwild.com/about/)';
const TODAY = new Date().toISOString().slice(0, 10);
const MONTHLY = process.argv.includes('--monthly');

/* 月报在每月 1 日运行，统计的是「上一个完整自然月」，因此月份标签与 GSC 窗口都取上月 */
const PREV_MONTH = (() => {
  const d = new Date();
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0));
  return { label: first.toISOString().slice(0, 7), start: first.toISOString().slice(0, 10), end: last.toISOString().slice(0, 10) };
})();
const REPORT_MONTH = MONTHLY ? PREV_MONTH.label : TODAY.slice(0, 7);

/* 已规划但未启用的模块：出现在 sitemap 或页面上即视为「空页面被收录」 */
const DISABLED_MODULES = ['knowledge', 'family', 'resources', 'games', 'music', 'learning', 'minnan'];

const R = { pass: [], warn: [], fail: [], info: [] };
const pass = (m) => R.pass.push(m);
const warn = (m) => R.warn.push(m);
const fail = (m) => R.fail.push(m);
const info = (m) => R.info.push(m);

/* ---------------------------------------------------------------- 抓取工具 */

async function get(url, { method = 'GET', redirect = 'follow', timeout = 25000, headers = {} } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeout);
    try {
      const t0 = Date.now();
      const res = await fetch(url, {
        method,
        redirect,
        signal: ac.signal,
        headers: { 'user-agent': UA, 'accept-language': 'en,zh-CN;q=0.9', ...headers },
      });
      const body = await res.text();
      clearTimeout(timer);
      return { ok: true, status: res.status, headers: res.headers, body, ms: Date.now() - t0, finalUrl: res.url };
    } catch (e) {
      clearTimeout(timer);
      if (attempt === 3) return { ok: false, status: 0, error: e.name === 'AbortError' ? '超时' : String(e.message || e) };
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}

/** 并发池：限速抓取，避免把生产站打成压测 */
async function pool(items, limit, worker) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await worker(items[idx], idx);
      }
    })
  );
  return out;
}

/* ---------------------------------------------------------------- 解析工具 */

const stripTags = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const pick = (html, re) => (html.match(re)?.[1] || '').trim();
const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** 显示宽度：中文/全角按 2 计，用于判断 title/description 在搜索结果里会不会被截断 */
const width = (s) => [...s].reduce((n, ch) => n + (/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(ch) ? 2 : 1), 0);

function parseHead(html) {
  const title = decode(pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i));
  const canonical = decode(pick(html, /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i))
    || decode(pick(html, /<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i));
  const desc = decode(pick(html, /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i))
    || decode(pick(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i));
  const robots = (pick(html, /<meta[^>]+name=["']robots["'][^>]*content=["']([^"']*)["']/i) || '').toLowerCase();
  const h1 = stripTags(pick(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i));
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const lang = pick(html, /<html[^>]+lang=["']([^"']+)["']/i);
  const links = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)) links.push(m[1]);
  const alt = (html.match(/<img\b(?![^>]*\balt=)[^>]*>/gi) || []).length;
  return { title, desc, canonical, robots, h1, h1Count, lang, links, imgNoAlt: alt, text: stripTags(html) };
}

const normUrl = (href, base) => {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    if (!u.pathname.endsWith('/') && !/\.[a-z0-9]{2,5}$/i.test(u.pathname)) u.pathname += '/';
    return u.href;
  } catch {
    return null;
  }
};

/** 5-gram shingle Jaccard，用于发现模板化/重复内容 */
function shingles(text, k = 5) {
  const t = text.toLowerCase().replace(/[\s\p{P}]+/gu, '');
  const set = new Set();
  for (let i = 0; i + k <= t.length; i++) set.add(t.slice(i, i + k));
  return set;
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/* ---------------------------------------------------------------- 1. sitemap */

async function checkSitemap() {
  const sitemapUrl = `${SITE}/sitemap.xml`;
  const res = await get(sitemapUrl);
  if (!res.ok || res.status !== 200) return { urls: [], error: `sitemap 无法访问（${res.error || res.status}）` };
  const ct = res.headers.get('content-type') || '';
  if (!/xml/.test(ct)) warn(`sitemap Content-Type 异常：${ct}`);
  else pass(`sitemap 可访问（${lnk(sitemapUrl)}），200，${ct}，${res.ms}ms`);

  const locs = [...res.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const lastmods = [...res.body.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1].trim());
  if (!locs.length) { fail('sitemap 未解析出任何 <loc>'); return { urls: [], error: 'sitemap 为空' }; }

  // 结构合法性
  if (/^\uFEFF/.test(res.body)) warn('sitemap 含 BOM 头');
  if (!res.body.startsWith('<?xml')) warn('sitemap 缺少 XML 声明');

  // 重复 / 协议 / 域名 / 大小写 / 尾斜杠
  const dup = locs.filter((l, i) => locs.indexOf(l) !== i);
  if (dup.length) fail(`sitemap 存在重复 URL ${dup.length} 条：${dup.slice(0, 3).join(' , ')}`);
  const badScheme = locs.filter((l) => !l.startsWith('https://'));
  if (badScheme.length) fail(`sitemap 含非 HTTPS URL ${badScheme.length} 条`);
  const badHost = locs.filter((l) => { try { return new URL(l).host !== HOST; } catch { return true; } });
  if (badHost.length) fail(`sitemap 含非 ${HOST} 的 URL ${badHost.length} 条：${badHost.slice(0, 3).join(' , ')}`);
  const noSlash = locs.filter((l) => { try { return !new URL(l).pathname.endsWith('/'); } catch { return false; } });
  if (noSlash.length) warn(`sitemap 有 ${noSlash.length} 条 URL 不以 / 结尾（与 trailingSlash 不一致）`);
  const legacyEn = locs.filter((l) => new URL(l).pathname.startsWith('/en/') || new URL(l).pathname === '/en/');
  if (legacyEn.length) fail(`sitemap 仍含旧 /en/ 路径 ${legacyEn.length} 条`);
  const leaked = locs.filter((l) => DISABLED_MODULES.some((d) => new URL(l).pathname.replace(/^\/zh/, '').startsWith(`/${d}/`)));
  if (leaked.length) fail(`sitemap 含未启用模块页面 ${leaked.length} 条：${leaked.slice(0, 3).join(' , ')}`);

  // lastmod
  const badLm = lastmods.filter((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d));
  if (badLm.length) fail(`lastmod 格式错误 ${badLm.length} 条`);
  const future = lastmods.filter((d) => d > TODAY);
  if (future.length) fail(`lastmod 为未来日期 ${future.length} 条：${[...new Set(future)].slice(0, 3).join(',')}`);
  const distinct = new Set(lastmods);
  if (lastmods.length && distinct.size === 1) warn('sitemap 全部 lastmod 相同，疑似使用构建日期（Google 会忽略该字段）');
  if (!badLm.length && !future.length) pass(`lastmod 全部合法（${distinct.size} 个不同日期）`);

  // 双语覆盖
  const hasZh = locs.some((l) => new URL(l).pathname.startsWith('/zh'));
  const enLocs = locs.filter((l) => !new URL(l).pathname.startsWith('/zh'));
  const zhLocs = locs.filter((l) => new URL(l).pathname.startsWith('/zh'));
  if (!hasZh) fail('sitemap 缺中文 URL');
  else if (enLocs.length !== zhLocs.length) warn(`中英数量不配对：英文 ${enLocs.length} / 中文 ${zhLocs.length}`);
  else pass(`中英双语配对：各 ${enLocs.length} 条，共 ${locs.length} 条`);

  // hreflang 集群回指
  const entries = [...res.body.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  let altBad = 0;
  for (const e of entries) {
    const u = e.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const alts = Object.fromEntries([...e.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((a) => [a[1], a[2]]));
    const p = new URL(u).pathname;
    const isZh = p.startsWith('/zh/');
    const enUrl = isZh ? `${SITE}${p.replace(/^\/zh/, '')}` : u;
    const zhUrl = isZh ? u : `${SITE}/zh${p}`;
    if (alts['en'] !== enUrl || alts['zh-CN'] !== zhUrl || alts['x-default'] !== enUrl) altBad++;
  }
  if (altBad) fail(`hreflang 集群回指错误 ${altBad} 条（x-default 必须指向本页英文版）`);
  else pass('hreflang 集群回指全部正确（en / zh-CN / x-default）');

  return { urls: locs, sitemapUrl, count: locs.length };
}

/* ---------------------------------------------------------------- 2. robots.txt */

async function checkRobots() {
  const res = await get(`${SITE}/robots.txt`);
  if (!res.ok || res.status !== 200) { fail(`robots.txt 无法访问（${res.error || res.status}）`); return; }
  const body = res.body;
  if (!/user-agent:\s*\*/i.test(body)) warn('robots.txt 缺 User-agent: * 段');
  if (/^\s*disallow:\s*\/\s*$/im.test(body)) fail('robots.txt 出现了 Disallow: /（全站被禁抓取）');
  const sm = body.match(/sitemap:\s*(\S+)/i)?.[1];
  if (!sm) fail('robots.txt 未声明 Sitemap');
  else if (!sm.startsWith(SITE)) warn(`robots.txt 的 Sitemap 指向 ${sm}，与站点域名不一致`);
  else pass(`robots.txt 正常（${lnk(`${SITE}/robots.txt`, 'Allow: /')}，Sitemap: ${sm}）`);
  if (/noindex/i.test(body)) fail('robots.txt 中出现 noindex（该写法不被支持且会干扰判断）');
}

/* ---------------------------------------------------------------- 3. 可访问性 */

async function checkReachability() {
  const home = await get(`${SITE}/`);
  if (home.ok && home.status === 200) {
    pass(`首页 200，${home.ms}ms`);
    if (home.ms > 2500) warn(`首页响应 ${home.ms}ms，偏慢（单次采样，CDN 冷启动会放大）`);
  } else fail(`首页不可访问（${home.error || home.status}）`);

  // http → https
  const httpUrl = `http://${HOST}/`;
  const h = await get(httpUrl, { redirect: 'manual' });
  if ([301, 308].includes(h.status) && (h.headers.get('location') || '').startsWith('https://')) pass('http → https 301 正常');
  else warn(`http 入口未按预期跳转 https：${lnk(httpUrl)} 返回 ${h.status}`);

  // 裸域 → www
  const apex = HOST.replace(/^www\./, '');
  const a = await get(`https://${apex}/`, { redirect: 'manual' });
  if ([301, 308].includes(a.status)) pass(`裸域 https://${apex} 301 → ${a.headers.get('location')}`);
  else fail(`裸域 ${lnk(`https://${apex}/`, apex)} 异常（状态 ${a.status || a.error}），会让域名级资源抓取失败`);
}

/* ---------------------------------------------------------------- 4/5/6/7/8/9 页面级 */

async function crawlPages(urls) {
  return pool(urls, 6, async (u) => {
    const res = await get(u);
    if (!res.ok) return { url: u, status: 0, error: res.error };
    const head = parseHead(res.body);
    return { url: u, status: res.status, ms: res.ms, ...head, xRobots: (res.headers.get('x-robots-tag') || '').toLowerCase() };
  });
}

function checkPages(pages, previous) {
  const live = pages.filter((p) => p.status === 200);
  const broken = pages.filter((p) => p.status !== 200);
  if (broken.length) fail(`${broken.length} 条 sitemap URL 访问异常：${broken.slice(0, 5).map((b) => `${lnk(b.url)}（${b.status || b.error}）`).join(' , ')}`);
  else pass(`${pages.length} 条 sitemap URL 全部 200`);

  /* 4. Title / Description */
  const titles = new Map(), descs = new Map();
  for (const p of live) {
    (titles.get(p.title) || titles.set(p.title, []).get(p.title)).push(p.url);
    (descs.get(p.desc) || descs.set(p.desc, []).get(p.desc)).push(p.url);
  }
  const dupTitle = [...titles].filter(([t, v]) => t && v.length > 1);
  const dupDesc = [...descs].filter(([d, v]) => d && v.length > 1);
  if (dupTitle.length) warn(`重复 Title ${dupTitle.length} 组：${dupTitle.slice(0, 3).map(([t, v]) => `"${t.slice(0, 30)}…"×${v.length}`).join(' , ')}`);
  else pass('Title 全部唯一');
  if (dupDesc.length) warn(`重复 Description ${dupDesc.length} 组：${dupDesc.slice(0, 3).map(([d, v]) => `"${d.slice(0, 24)}…"×${v.length}`).join(' , ')}`);
  else pass('Description 全部唯一');

  const noTitle = live.filter((p) => !p.title);
  const noDesc = live.filter((p) => !p.desc);
  if (noTitle.length) fail(`${noTitle.length} 页缺 Title：${noTitle.slice(0, 3).map((p) => lnk(p.url)).join(' , ')}`);
  if (noDesc.length) fail(`${noDesc.length} 页缺 Description：${noDesc.slice(0, 3).map((p) => lnk(p.url)).join(' , ')}`);
  const longTitle = live.filter((p) => width(p.title) > 60);
  const longDesc = live.filter((p) => width(p.desc) > 160);
  if (longTitle.length) warn(`${longTitle.length} 页 Title 超 60 显示宽度（搜索结果会被截断）：\n` + longTitle.map((p) => `  - ${width(p.title)}｜${p.title}｜${lnk(p.url)}`).join('\n'));
  if (longDesc.length) warn(`${longDesc.length} 页 Description 超 160 显示宽度：\n` + longDesc.map((p) => `  - ${width(p.desc)}｜${lnk(p.url)}`).join('\n'));
  const thinDesc = live.filter((p) => p.desc && width(p.desc) < 50);
  if (thinDesc.length) warn(`${thinDesc.length} 页 Description 过短（<50 显示宽度）：${thinDesc.slice(0, 3).map((p) => lnk(p.url)).join(' , ')}`);
  if (!longTitle.length && !longDesc.length && !thinDesc.length) pass('Title / Description 长度全部在合理区间');

  /* 6. Canonical */
  const canonBad = [], canonMissing = [], canonDup = new Map();
  for (const p of live) {
    if (!p.canonical) { canonMissing.push(p.url); continue; }
    const c = p.canonical.replace(/\/?$/, '/');
    if (c !== p.url) canonBad.push(`${p.url} → ${c}`);
    canonDup.set(p.canonical, (canonDup.get(p.canonical) || 0) + 1);
  }
  if (canonMissing.length) fail(`${canonMissing.length} 页缺 canonical：${canonMissing.slice(0, 3).map((u) => lnk(u)).join(' , ')}`);
  if (canonBad.length) fail(`${canonBad.length} 页 canonical 未指向自身：${canonBad.slice(0, 5).join(' , ')}`);
  const shared = [...canonDup].filter(([, n]) => n > 1);
  if (shared.length) fail(`${shared.length} 个 canonical 被多页共用（会把页面合并掉）：${shared.slice(0, 3).map(([c, n]) => `${c}×${n}`).join(' , ')}`);
  if (!canonMissing.length && !canonBad.length && !shared.length) pass('canonical 全部自指且唯一');

  /* 7. noindex */
  const noindexed = live.filter((p) => /noindex|none/.test(p.robots) || /noindex/.test(p.xRobots));
  if (noindexed.length) fail(`${noindexed.length} 页被 noindex 却仍在 sitemap：${noindexed.slice(0, 5).map((p) => lnk(p.url)).join(' , ')}`);
  else pass('无 noindex 页面混入 sitemap');

  /* 8. 内链 */
  const inlinks = new Map(live.map((p) => [p.url, new Set()]));
  for (const p of live) {
    for (const href of p.links) {
      const t = normUrl(href, p.url);
      if (t && inlinks.has(t) && t !== p.url) inlinks.get(t).add(p.url);
    }
  }
  const orphans = [...inlinks].filter(([, s]) => s.size === 0).map(([u]) => u);
  const weak = [...inlinks].filter(([, s]) => s.size === 1).map(([u]) => u);
  if (orphans.length) fail(`${orphans.length} 页无任何站内入链（孤岛页）：${orphans.slice(0, 5).map((u) => lnk(u)).join(' , ')}`);
  if (weak.length) warn(`${weak.length} 页只有 1 个入链：${weak.slice(0, 5).map((u) => lnk(u)).join(' , ')}`);
  if (!orphans.length && !weak.length) pass(`内链健康：${live.length} 页均 ≥2 个入链，中位 ${median([...inlinks.values()].map((s) => s.size))}`);

  /* 9. 重复 / 低质 */
  const texts = live.map((p) => ({ url: p.url, len: p.text.length, sh: shingles(p.text) }));
  const thin = texts.filter((t) => t.len < 600);
  if (thin.length) warn(`${thin.length} 页可见文本过少（<600 字符，可能被判低质）：${thin.slice(0, 5).map((t) => `${lnk(t.url)}（${t.len} 字符）`).join(' , ')}`);
  const dups = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const s = jaccard(texts[i].sh, texts[j].sh);
      if (s > 0.9) dups.push({ a: texts[i].url, b: texts[j].url, s: +s.toFixed(3) });
    }
  }
  if (dups.length) warn(`${dups.length} 对页面正文相似度 >90%（近似重复）：${dups.slice(0, 3).map((d) => `${lnk(d.a)} ≈ ${lnk(d.b)}（${d.s}）`).join(' , ')}`);
  else pass('未发现正文相似度 >90% 的重复页面');

  /* 新增页面（对比上次快照） */
  let newPages = [];
  if (previous && previous.urls) {
    newPages = live.filter((p) => !previous.urls[p.url]).map((p) => p.url);
  }
  if (newPages.length) {
    const missing = newPages.filter((u) => { const p = live.find((x) => x.url === u); return !p.title || !p.desc || !p.canonical || inlinks.get(u).size === 0; });
    if (missing.length) fail(`新增页面缺 Title/Description/Canonical/内链：${missing.join(' , ')}`);
    else pass(`新增 ${newPages.length} 页，Title/Description/Canonical/内链齐备`);
  }

  return { live, inlinks, newPages, texts, orphans, thin, dups };
}

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/* 报告里出现的 URL 一律写成 Markdown 链接，方便直接点开核对 */
const pathOf = (u) => { try { return new URL(u).pathname; } catch { return u; } };
const lnk = (u, label) => `[${label || pathOf(u)}](${u})`;

/* ---------------------------------------------------------------- 额外：软 404 */

async function checkSoft404() {
  const probe = `${SITE}/__seo-probe-${Math.random().toString(36).slice(2, 8)}/`;
  const res = await get(probe);
  if (!res.ok) { warn(`软 404 探测请求失败（${res.error}），本次跳过`); return; }
  if (res.status === 404) pass('不存在的 URL 返回 404（无软 404）');
  else fail(`不存在的 URL 返回 ${res.status}（软 404，GSC 会报「已提交但未编入索引」）`);
}

/* ---------------------------------------------------------------- 10. GSC */

async function gscToken(cred) {
  const now = Math.floor(Date.now() / 1000);
  const aud = cred.token_uri || 'https://oauth2.googleapis.com/token';
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const payload = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
    iss: cred.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud, iat: now, exp: now + 3600,
  })}`;
  const sig = crypto.createSign('RSA-SHA256').update(payload).sign(cred.private_key).toString('base64url');
  const res = await fetch(aud, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${payload}.${sig}` }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error(`获取 token 失败：${JSON.stringify(j).slice(0, 200)}`);
  return j.access_token;
}

async function checkGSC() {
  if (!fs.existsSync(GSC_CREDS)) {
    return {
      connected: false,
      reason: `未找到 GSC 凭据（${path.relative(process.cwd(), GSC_CREDS)}）`,
    };
  }
  try {
    const cred = JSON.parse(fs.readFileSync(GSC_CREDS, 'utf8'));
    const token = await gscToken(cred);
    const auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    /* 月报取上一个完整自然月；周检取最近 30 天（GSC 数据通常滞后 2 天） */
    const end = MONTHLY ? PREV_MONTH.end : new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    const start = MONTHLY ? PREV_MONTH.start : new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);

    const q = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ startDate: start, endDate: end, dimensions: ['query'], rowLimit: 25 }),
    }).then((r) => r.json());

    const sm = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/sitemaps`, { headers: auth }).then((r) => r.json());

    return { connected: true, window: { start, end }, rows: q.rows || [], sitemaps: sm.sitemap || [], error: q.error || null };
  } catch (e) {
    return { connected: false, reason: `GSC 调用失败：${String(e.message || e).slice(0, 200)}` };
  }
}

/* ---------------------------------------------------------------- 报告 */

function renderReport(ctx, gsc, previous) {
  const { sitemap, pages, pageChecks } = ctx;
  const L = [];
  const title = MONTHLY ? `ToolWild SEO 月报 · ${REPORT_MONTH}` : `ToolWild SEO 周检 · ${TODAY}`;
  L.push(`# ${title}`, '');
  L.push(`站点：${lnk(SITE, SITE)} ｜ 执行时间：${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC ｜ 方式：只读抓取`, '');

  const status = R.fail.length ? '❌ 发现需处理问题' : R.warn.length ? '⚠️ 有告警，无阻断问题' : '✅ 全部通过';
  L.push(`**结论：${status}** ｜ 通过 ${R.pass.length} · 告警 ${R.warn.length} · 失败 ${R.fail.length}`, '');

  L.push('## 一、检查结果总览', '');
  L.push('| # | 检查项 | 结果 | 说明 |', '|---|---|---|---|');
  const row = (n, name, ok, note) => L.push(`| ${n} | ${name} | ${ok === 'fail' ? '❌ 失败' : ok === 'warn' ? '⚠️ 告警' : '✅ 通过'} | ${note} |`);
  row(1, 'Sitemap', sitemap.error ? 'fail' : R.fail.some((m) => /sitemap/i.test(m)) ? 'fail' : R.warn.some((m) => /sitemap|lastmod/i.test(m)) ? 'warn' : 'pass', `${lnk(`${SITE}/sitemap.xml`, `${sitemap.count || 0} 条 URL`)}`);
  row(2, 'Robots.txt', R.fail.some((m) => /robots/i.test(m)) ? 'fail' : R.warn.some((m) => /robots/i.test(m)) ? 'warn' : 'pass', lnk(`${SITE}/robots.txt`, 'Allow + Sitemap 声明'));
  row(3, '站点可访问', R.fail.some((m) => /首页|裸域/.test(m)) ? 'fail' : 'pass', R.fail.find((m) => /裸域|首页/.test(m)) || '首页 / 跳转链正常');
  row(4, 'Title / Description', R.fail.some((m) => /Title|Description/.test(m)) ? 'fail' : R.warn.some((m) => /Title|Description/.test(m)) ? 'warn' : 'pass', `${pageChecks.live.length} 页`);
  row(5, '4xx / 5xx', R.fail.some((m) => /访问异常|软 404/.test(m)) ? 'fail' : 'pass', '全量 URL + 软 404 探测');
  row(6, 'Canonical', R.fail.some((m) => /canonical/.test(m)) ? 'fail' : 'pass', '自指且唯一');
  row(7, 'noindex', R.fail.some((m) => /noindex/.test(m)) ? 'fail' : 'pass', '与 sitemap 不冲突');
  row(8, '内链', R.fail.some((m) => /入链|新增页面/.test(m)) ? 'fail' : R.warn.some((m) => /入链/.test(m)) ? 'warn' : 'pass', `孤岛页 ${pageChecks.orphans.length}`);
  row(9, '重复 / 低质', R.warn.some((m) => /相似度|可见文本/.test(m)) ? 'warn' : 'pass', `疑似重复 ${pageChecks.dups.length} 对`);
  row(10, 'GSC 收录数据', gsc.connected ? 'pass' : 'warn', gsc.connected ? '已连接' : '未连接，需你提供');
  L.push('');

  if (R.fail.length) { L.push('## 二、必须处理', ''); R.fail.forEach((m) => L.push(`- ${m}`)); L.push(''); }
  if (R.warn.length) { L.push('## 三、告警（建议排期，不阻断）', ''); R.warn.forEach((m) => L.push(`- ${m}`)); L.push(''); }
  L.push('## 四、通过项明细', ''); R.pass.forEach((m) => L.push(`- ${m}`)); L.push('');
  if (R.info.length) { L.push('## 五、环境信息', ''); R.info.forEach((m) => L.push(`- ${m}`)); L.push(''); }

  /* GSC 段 */
  L.push('## 六、Google Search Console', '');
  if (!gsc.connected) {
    L.push('**本次未获取到 GSC 数据，以下指标一律留空，不估算、不推断。**', '');
    L.push(`原因：${gsc.reason}`, '');
    L.push('需要的十项指标（已发现 / 已抓取 / 已收录 / 未收录及原因 / 点击 / 展示 / 平均排名 / CTR / 新增页面表现）无法从公开页面获得。', '');
    L.push('两种补齐方式，任选其一：');
    L.push('1. **授予只读访问**：GSC → 设置 → 用户和权限 → 添加服务账号（`reports/seo/gsc-credentials.json` 里的 `client_email`）为「受限」用户。之后本脚本自动拉取。');
    L.push('2. **手动提供**：把 GSC「效果」页导出的 CSV（或截图里的数字）给我，我填入报告并做同比分析。');
  } else {
    const rows = gsc.rows || [];
    const sum = rows.reduce((a, r) => ({ clicks: a.clicks + r.clicks, imp: a.imp + r.impressions }), { clicks: 0, imp: 0 });
    const pos = rows.length ? rows.reduce((a, r) => a + r.position, 0) / rows.length : 0;
    L.push(`统计窗口：${gsc.window.start} ~ ${gsc.window.end}（近 30 天，GSC 数据通常滞后 2 天）`, '');
    L.push('| 指标 | 数值 |', '|---|---|');
    L.push(`| 自然搜索点击量 | ${sum.clicks} |`);
    L.push(`| 搜索展示次数 | ${sum.imp} |`);
    L.push(`| 平均排名 | ${pos ? pos.toFixed(1) : '—'} |`);
    L.push(`| CTR | ${sum.imp ? ((sum.clicks / sum.imp) * 100).toFixed(2) + '%' : '—'} |`);
    L.push(`| sitemap 状态 | ${(gsc.sitemaps || []).map((s) => `${s.path}：${s.errors || 0} 错误 / ${s.warnings || 0} 告警`).join('；') || '未查询到已提交记录'} |`);
    L.push('', '> 已发现 / 已抓取 / 已收录的逐页状态需调用 URL Inspection API（每 URL 一次），本项目未实现批量拉取，请以 GSC 页面显示为准。');
  }
  L.push('');

  /* 新增页面 */
  L.push('## 七、新增页面（对比上次运行）', '');
  if (!previous) L.push('首次运行，本次结果作为基线快照。', '');
  else if (!pageChecks.newPages.length) L.push('本次未发现新增页面。', '');
  else {
    L.push('| URL | Title | Description | 入链数 |', '|---|---|---|---|');
    for (const u of pageChecks.newPages) {
      const p = pageChecks.live.find((x) => x.url === u);
      L.push(`| ${lnk(u)} | ${p?.title || '—'} | ${(p?.desc || '—').slice(0, 40)}… | ${pageChecks.inlinks.get(u)?.size ?? 0} |`);
    }
  }
  L.push('');

  if (MONTHLY) {
    L.push(`## 八、${REPORT_MONTH} 月度汇总`, '');
    const h = ctx.history || [];
    const NA = '**无数据（GSC 未连接）**';
    L.push('| # | 指标 | 数值 | 来源 |', '|---|---|---|---|');
    L.push(`| 1 | 已发现页面数量 | ${lnk(`${SITE}/sitemap.xml`, `sitemap ${sitemap.count || 0} 条`)}；GSC 侧 ${gsc.connected ? '见 GSC 段' : NA} | 站点 sitemap / GSC |`);
    L.push(`| 2 | 已抓取页面数量 | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 3 | 已收录页面数量 | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 4 | 未收录页面及原因 | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 5 | 自然搜索点击量 | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 6 | 搜索展示次数 | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 7 | 平均排名 | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 8 | 点击率 CTR | ${gsc.connected ? '见 GSC 段' : NA} | GSC |`);
    L.push(`| 9 | 本月新增页面表现 | 新增 ${ctx.monthNew.length} 个；表现数据 ${gsc.connected ? '见 GSC 段' : NA} | 快照对比 / GSC |`);
    L.push(`| 10 | 下月优化建议 | 见下 | 本次检查 |`);
    L.push('');
    L.push(`> 可核实的站点侧数据：${pageChecks.live.length} 个页面可正常访问，${pageChecks.orphans.length} 个孤岛页，${pageChecks.dups.length} 对疑似重复，${PREV_MONTH.label} 期间完成周检 ${(h || []).filter((x) => x.date.startsWith(PREV_MONTH.label) && x.mode === 'weekly').length} 次。`);
    L.push('');
    L.push('**下月建议（按影响排序）**', '');
    const sugg = [];
    if (R.fail.length) sugg.push(`先清掉 ${R.fail.length} 项失败项：${R.fail.map((m) => m.split('（')[0].split('：')[0]).join('；')}。`);
    if (!gsc.connected) sugg.push('接入 GSC 只读凭据，把「收录数 / 未收录原因」变成可量化指标——没有这个数，后面所有优化都是盲调。');
    if (pageChecks.dups.length) sugg.push('对相似度高的页面做差异化：补独有说明、调整示例数据与 FAQ，避免被判重复。');
    if (pageChecks.thin.length) sugg.push(`给 ${pageChecks.thin.length} 个文本过少的页面补「使用说明 + FAQ」正文。`);
    if (!sugg.length) sugg.push('保持每周检查节奏，观察新页面的收录速度与查询词变化。');
    sugg.forEach((s) => L.push(`- ${s}`));
    L.push('');
  }

  L.push('---', '');
  L.push('> 本报告由 `scripts/seo-audit.mjs` 只读生成，未对生产环境做任何修改。发现问题仅记录，修复需另行确认。');
  return L.join('\n');
}

/* ---------------------------------------------------------------- main */

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const previous = fs.existsSync(SNAPSHOT) ? JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')) : null;
  const history = fs.existsSync(HISTORY)
    ? fs.readFileSync(HISTORY, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];

  info(`目标站点 ${SITE}｜UA ${UA.split(' ')[0]}`);

  const sitemap = await checkSitemap();
  await checkRobots();
  await checkReachability();

  let pageChecks = { live: [], inlinks: new Map(), newPages: [], orphans: [], thin: [], dups: [] };
  if (sitemap.urls.length) {
    const pages = await crawlPages(sitemap.urls);
    pageChecks = checkPages(pages, previous);
    await checkSoft404();
  } else {
    fail('sitemap 无有效 URL，跳过页面级检查');
  }

  const gsc = await checkGSC();

  const ctx = { sitemap, pageChecks, history };
  const monthPrefix = REPORT_MONTH;
  /* 近 30 天内首次出现的页面（历史记录用于月报的「本月新增」） */
  ctx.monthNew = pageChecks.newPages;

  const md = renderReport(ctx, gsc, previous);
  const outFile = path.join(OUT_DIR, MONTHLY ? `monthly-${monthPrefix}.md` : `weekly-${TODAY}.md`);
  fs.writeFileSync(outFile, md + '\n');

  /* 快照与历史 */
  const snapshot = {
    generatedAt: new Date().toISOString(),
    urls: Object.fromEntries(pageChecks.live.map((p) => [p.url, { title: p.title, desc: p.desc, canonical: p.canonical, textLen: p.text.length }])),
  };
  fs.writeFileSync(SNAPSHOT, JSON.stringify(snapshot, null, 2));
  fs.appendFileSync(HISTORY, JSON.stringify({
    date: TODAY, mode: MONTHLY ? 'monthly' : 'weekly',
    urls: sitemap.count || 0, live: pageChecks.live.length,
    pass: R.pass.length, warn: R.warn.length, fail: R.fail.length,
    gsc: gsc.connected,
  }) + '\n');

  console.log(`\n${'='.repeat(60)}`);
  console.log(`通过 ${R.pass.length} ｜ 告警 ${R.warn.length} ｜ 失败 ${R.fail.length}`);
  if (R.fail.length) { console.log('\n失败项：'); R.fail.forEach((m) => console.log('  ✗ ' + m)); }
  if (R.warn.length) { console.log('\n告警项：'); R.warn.forEach((m) => console.log('  ! ' + m)); }
  console.log(`\n报告：${path.relative(process.cwd(), outFile)}`);
  console.log(`GSC：${gsc.connected ? '已连接' : '未连接 — ' + gsc.reason}`);
  console.log('='.repeat(60));
  if (R.fail.length) process.exitCode = 1;
}

main().catch((e) => { console.error('检查脚本异常：', e); process.exitCode = 2; });

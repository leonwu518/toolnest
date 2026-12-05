/**
 * 收藏图标源（纯函数，浏览器与 Node 通用）
 *
 * 隐私原则：图标只来自两处——
 *   1. 书签文件自带的 ICON 属性（data:image/...，完全本地）
 *   2. 目标网站自身的图标路径（浏览器直连该站，不经过任何第三方服务）
 * 绝不引入 Google/DuckDuckGo 等公共图标接口，避免把收藏域名泄露给第三方。
 *
 * 安全原则：favicon 会进入 <img src>，必须过滤危险协议（javascript:/data:text/html 等）。
 * 对网址只取规范化域名后拼出固定路径，杜绝把用户输入的任意 URL 当图标源。
 *
 * 清晰度原则（2026-12-06）：卡片图标显示 34 CSS px，2 倍屏上需要 68 物理像素。
 * 书签导出的 ICON 属性绝大多数是 16×16 快照，铺满 34px 等于放大 4 倍多，糊成一团。
 * 所以候选按「可能更清晰」排序，渲染层读 naturalWidth 逐个比对，不够就换下一个；
 * 全都不够时按真实尺寸显示，宁可略小也不放大。
 */

import { parseUrl } from './normalize-url.js';

/** data:image 图标最大长度（base64 字符串，约 256KB 图像，足够 favicon） */
export const MAX_DATA_ICON_LENGTH = 350000;

/** 卡片图标的显示尺寸（CSS px），与 my-links.css 里 .ml-icon 保持一致 */
export const ICON_CSS_SIZE = 34;

/** 该尺寸在给定设备像素比下需要的物理像素 */
export function iconTargetPixels(dpr = 1) {
  const ratio = Number(dpr) > 0 ? Number(dpr) : 1;
  return Math.round(ICON_CSS_SIZE * ratio);
}

/** 判断是否为可安全放入 <img src> 的 data:image 图标 */
export function isSafeDataIcon(value) {
  if (typeof value !== 'string') return false;
  if (value.length > MAX_DATA_ICON_LENGTH) return false;
  // 仅允许图片 MIME；禁止 data:text/html、data:image/svg+xml（可能带脚本）等
  return /^data:image\/(png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i.test(value);
}

/**
 * 该网址对应的主机名候选，按尝试顺序：
 *   原始 host（可能带 www）→ 规范化域名（去 www）→ 反向补 www 变体
 *
 * 为什么要补 www：保存时会规范化成裸域，而不少站点把静态资源只部署在 www 上
 * （本站 toolwild.com 的 IPv4 只挂在 www 后面）。若只按裸域拼图标地址，
 * 明明能访问的站点也会取不到图标。
 * @returns {string[]} 去重后的主机名，无法解析时为空数组
 */
export function iconHosts(url) {
  const parsed = parseUrl(url);
  if (!parsed?.domain) return [];
  let host = '';
  try {
    const text = String(url).trim();
    const raw = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
    host = new URL(raw).hostname.toLowerCase().replace(/\.$/, '');
  } catch { host = ''; }
  if (!host || !host.includes('.')) host = parsed.domain;
  const base = [...new Set([host, parsed.domain].filter(Boolean))];
  const withWww = base.filter((h) => !h.startsWith('www.')).map((h) => `www.${h}`);
  return [...new Set([...base, ...withWww])];
}

/**
 * 由网址派生目标站 favicon.ico 地址（规范化域名版本，去 www）。
 * 保留此函数是为了「同一站点只产生一条 URL」的判定场景；
 * 真正加载图标请用 iconChain()，它会同时试原始 host。
 * @returns {string} 安全图标 URL，无法解析时返回空串
 */
export function siteFaviconUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed?.domain) return '';
  return `https://${parsed.domain}/favicon.ico`;
}

/**
 * 同一主机下的高清图标地址。
 * apple-touch-icon 按苹果惯例是 180×180（各站实际 120~180），比 favicon.ico
 * 常见的 16/32 清晰得多，路径固定、不必解析 HTML，也不需要第三方接口。
 * @returns {string[]} 无法解析时返回空数组
 */
export function siteHiResIconUrls(url) {
  const hosts = iconHosts(url);
  return hosts.length ? [`https://${hosts[0]}/apple-touch-icon.png`] : [];
}

/**
 * 一条收藏的图标候选链，按尝试顺序排列：
 *   favicon.ico（每个 host 变体都试，命中率最高）
 *   → apple-touch-icon（仅主 host，作为低分辨率时的升级源，通常 180）
 *   → data 图标（书签导出快照，多数 16×16，只作离线兜底）
 * 渲染层逐个尝试，naturalWidth 达到所需物理像素就停。
 * @param {{favicon?:string,url?:string,domain?:string}} link
 * @param {{allowSiteFavicon?:boolean}} options allowSiteFavicon=false 时只用 data 图标
 * @returns {string[]}
 */
export function iconChain(link = {}, options = {}) {
  const { allowSiteFavicon = true } = options;
  const chain = [];
  if (allowSiteFavicon) {
    const target = link.url || link.domain || '';
    const hosts = iconHosts(target);
    for (const host of hosts) chain.push(`https://${host}/favicon.ico`);
    /* 高清图只试主 host：每个变体都试会让失败站点的请求数翻倍 */
    chain.push(...siteHiResIconUrls(target));
  }
  if (isSafeDataIcon(link.favicon)) chain.push(link.favicon);
  return [...new Set(chain.filter(Boolean))];
}

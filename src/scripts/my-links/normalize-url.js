/**
 * URL 规范化与去重（纯函数，浏览器与 Node 通用）
 *
 * 去重键刻意忽略协议与 www：同一个站点被存成 http/https、带 www/不带 www
 * 是收藏夹里最常见的重复来源。跟踪参数（utm_ 前缀、gclid 等）也一并剔除，
 * 否则从广告链接收藏一次、从干净链接收藏一次会产生两条记录。
 */

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'utm_id', 'utm_name', 'gclid', 'fbclid', 'msclkid', 'dclid', 'igshid',
  'mc_cid', 'mc_eid', 'ref', 'ref_src', 'source', 'spm',
]);

const hasScheme = (s) => /^[a-z][a-z0-9+.-]*:/i.test(s);
const looksLikeDomain = (s) => /^([\w-]+\.)+[a-z]{2,}([/:?#]|$)/i.test(s);

/** 解析为规范化 URL 对象；非法输入返回 null */
export function parseUrl(input) {
  if (typeof input !== 'string') return null;
  let raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  if (!hasScheme(raw)) {
    if (!looksLikeDomain(raw)) return null;
    raw = `https://${raw}`;
  }
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!host.includes('.') || !/^[a-z0-9.-]+$/i.test(host)) return null;
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return null;

  let port = url.port;
  if ((url.protocol === 'https:' && port === '443') || (url.protocol === 'http:' && port === '80')) port = '';

  const pathname = url.pathname.replace(/\/+$/, '') || '';
  const pairs = [...url.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAMS.has(key.toLowerCase()))
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const search = pairs.length ? `?${new URLSearchParams(pairs).toString()}` : '';

  return {
    protocol: url.protocol,
    domain: host,
    port,
    pathname,
    search,
    normalized: `${url.protocol}//${host}${port ? `:${port}` : ''}${pathname}${search}`,
  };
}

/** 规范化后的 URL 字符串；非法输入返回空串 */
export function normalizeUrl(input) {
  return parseUrl(input)?.normalized || '';
}

/**
 * 去重键：协议无关、保留子域与路径、丢弃跟踪参数与片段。
 * 例：http://www.Example.com/a/?utm_source=x#top → example.com/a
 */
export function dedupeKey(input) {
  const p = parseUrl(input);
  if (!p) return '';
  return `${p.domain}${p.port ? `:${p.port}` : ''}${p.pathname}${p.search}`.toLowerCase();
}

export function isValidUrl(input) {
  return parseUrl(input) !== null;
}

/** 只取域名，供卡片显示与自动命名使用 */
export function domainFromUrl(input) {
  return parseUrl(input)?.domain || '';
}

/** 由域名推断一个可读名称，用于书签导入时没有标题的情况 */
export function suggestName(input) {
  const domain = domainFromUrl(input);
  if (!domain) return '';
  const label = domain.split('.')[0];
  return label.charAt(0).toUpperCase() + label.slice(1);
}

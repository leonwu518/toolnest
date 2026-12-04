/**
 * 收藏图标源（纯函数，浏览器与 Node 通用）
 *
 * 隐私原则：图标只来自两处——
 *   1. 书签文件自带的 ICON 属性（data:image/...，完全本地）
 *   2. 目标网站自身的 /favicon.ico（浏览器直连该站，不经过任何第三方服务）
 * 绝不引入 Google/DuckDuckGo 等公共图标接口，避免把收藏域名泄露给第三方。
 *
 * 安全原则：favicon 会进入 <img src>，必须过滤危险协议（javascript:/data:text/html 等）。
 * 对网址只取规范化域名后拼出固定路径，杜绝把用户输入的任意 URL 当图标源。
 */
import { parseUrl } from './normalize-url.js';

/** data:image 图标最大长度（base64 字符串，约 256KB 图像，足够 favicon） */
export const MAX_DATA_ICON_LENGTH = 350000;

/** 判断是否为可安全放入 <img src> 的 data:image 图标 */
export function isSafeDataIcon(value) {
  if (typeof value !== 'string') return false;
  if (value.length > MAX_DATA_ICON_LENGTH) return false;
  // 仅允许图片 MIME；禁止 data:text/html、data:image/svg+xml（可能带脚本）等
  return /^data:image\/(png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i.test(value);
}

/**
 * 由网址派生目标站 favicon.ico 地址。
 * 只取规范化域名与协议，路径固定为 /favicon.ico，丢弃原网址的路径/参数/片段。
 * 协议强制 https（现代站点普遍支持；混合内容下浏览器会拦截 http 图片）。
 * @returns {string} 安全图标 URL，无法解析时返回空串
 */
export function siteFaviconUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed?.domain) return '';
  return `https://${parsed.domain}/favicon.ico`;
}

/**
 * 计算一条收藏最终使用的图标源。
 * 优先级：书签自带的安全 data 图标 > 目标站 favicon.ico > 空（回退字母头像）。
 * @param {{favicon?:string,url?:string,domain?:string}} link
 * @param {{allowSiteFavicon?:boolean}} options  allowSiteFavicon=false 时只接受 data 图标
 * @returns {string}
 */
export function resolveIconSrc(link = {}, options = {}) {
  const { allowSiteFavicon = true } = options;
  if (isSafeDataIcon(link.favicon)) return link.favicon;
  if (!allowSiteFavicon) return '';
  return siteFaviconUrl(link.url || link.domain || '');
}

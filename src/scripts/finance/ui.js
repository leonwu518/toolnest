/* 财务计算器共用的前端小工具：格式化、取值、复制、分段控件 */

/** 从页面里的 JSON 读界面文案 */
export function readUI(id) {
  const el = document.getElementById(id);
  if (!el) return {};
  try {
    return JSON.parse(el.textContent || '{}');
  } catch {
    return {};
  }
}

/** 金额格式化：千分位 + 固定两位小数 */
export function money(v, lang = 'zh') {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** 整数金额（金额大到不需要分的时候用） */
export function money0(v, lang = 'zh') {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 0 });
}

/** 万 / 亿 缩写，用于坐标轴 */
export function compact(v, lang = 'zh') {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n);
  if (lang === 'zh') {
    if (abs >= 1e8) return `${(n / 1e8).toFixed(2)}亿`;
    if (abs >= 1e4) return `${(n / 1e4).toFixed(abs >= 1e6 ? 0 : 1)}万`;
    return String(Math.round(n));
  }
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(0)}k`;
  return String(Math.round(n));
}

/** 百分比 */
export function pct(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** 取数字；空串 / 非法值返回 NaN，交给上层判空 */
export function num(el) {
  if (!el) return NaN;
  const raw = String(el.value).replace(/[,\s]/g, '');
  if (raw === '') return NaN;
  return Number(raw);
}

/** 绑定一组输入，任意变动即回调（防抖 120ms，避免输入过程中频繁重算） */
export function onInput(els, cb, delay = 120) {
  let timer = 0;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(cb, delay);
  };
  els.forEach((el) => {
    if (!el) return;
    el.addEventListener('input', fire);
    el.addEventListener('change', fire);
  });
}

/** 分段控件：返回当前选中值 */
export function segValue(root, name) {
  const checked = root && root.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : '';
}

/** 复制文本，返回是否成功 */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 继续走降级 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** 复制按钮的短暂反馈 */
export function flashLabel(el, text, ms = 1600) {
  if (!el) return;
  const old = el.textContent;
  el.textContent = text;
  setTimeout(() => { el.textContent = old; }, ms);
}

/** SVG 元素创建，带属性 */
export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

import zh from './zh.js';
import en from './en.js';
import { myLinks as myLinksEn } from './my-links-en.js';
import { myLinks as myLinksZh } from './my-links-zh.js';
import { toolCount } from '../lib/counts.js';
import { LANGS, DEFAULT_LANG } from '../lib/site.js';

/** 构建时把文案中的 {TOOL_COUNT} 替换为实际工具数量（工具 + 财务计算器），
 * 新增工具或打开新模块都无需手改文案。口径定义见 src/lib/counts.js */
const fillCount = (value) => {
  if (typeof value === 'string') return value.replaceAll('{TOOL_COUNT}', String(toolCount));
  if (Array.isArray(value)) return value.map(fillCount);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillCount(v)]));
  return value;
};

export const dictionaries = { zh: fillCount(zh), en: fillCount(en) };

export function isLang(v) {
  return LANGS.includes(v);
}

/** 取得完整字典；fallback 为英文，避免某个键漏译导致页面报错 */
export function getDict(lang) {
  return dictionaries[lang] || en;
}

/** 工具文案：以英文为底，覆盖为目标语言，保证任何缺失键都有可读值 */
export function getToolI18n(lang, slug) {
  const dict = getDict(lang);
  const base = (en.tools && en.tools[slug]) || {};
  const own = (dict.tools && dict.tools[slug]) || {};
  return {
    ...base,
    ...own,
    ui: { ...(base.ui || {}), ...(own.ui || {}) },
    faqs: own.faqs || base.faqs || [],
    howto: own.howto || base.howto || { title: '', steps: [] },
  };
}

/** 财务计算器文案：英文兜底，目标语言覆盖，ui 做浅合并 */
export function getFinanceI18n(lang, slug) {
  const dict = getDict(lang);
  const base = (en.finance && en.finance[slug]) || {};
  const own = (dict.finance && dict.finance[slug]) || {};
  return {
    ...base,
    ...own,
    ui: { ...(base.ui || {}), ...(own.ui || {}) },
    faqs: own.faqs || base.faqs || [],
    formulas: own.formulas || base.formulas || [],
    disclaimer: own.disclaimer || base.disclaimer || '',
  };
}

/** 社保与退休计算器文案：英文兜底，目标语言覆盖，ui 做浅合并 */
export function getSocialSecurityI18n(lang, slug) {
  const dict = getDict(lang);
  const base = (en.socialSecurity && en.socialSecurity[slug]) || {};
  const own = (dict.socialSecurity && dict.socialSecurity[slug]) || {};
  return {
    ...base,
    ...own,
    ui: { ...(base.ui || {}), ...(own.ui || {}) },
    faqs: own.faqs || base.faqs || [],
    formulas: own.formulas || base.formulas || [],
    disclaimer: own.disclaimer || base.disclaimer || '',
  };
}

/** 棋类游戏文案：英文兜底，目标语言覆盖，ui 做浅合并 */
export function getGameI18n(lang, slug) {
  const dict = getDict(lang);
  const base = (en.games && en.games[slug]) || {};
  const own = (dict.games && dict.games[slug]) || {};
  return {
    ...base,
    ...own,
    ui: { ...(base.ui || {}), ...(own.ui || {}) },
    faqs: own.faqs || base.faqs || [],
    howto: own.howto || base.howto || [],
  };
}

/** My Links 文案：英文兜底，中文覆盖；ui 做浅合并后由 MainLayout 注入 data-ui */
export function getMyLinksI18n(lang) {
  const own = lang === 'zh' ? myLinksZh : myLinksEn;
  return { ...myLinksEn, ...own, ui: { ...myLinksEn.ui, ...own.ui } };
}

/** 分类文案 */
export function getCategoryI18n(lang, id) {
  const dict = getDict(lang);
  return { ...(en.categories[id] || {}), ...(dict.categories[id] || {}) };
}

/** 静态页面文案 */
export function getPageI18n(lang, slug) {
  const dict = getDict(lang);
  return { ...(en.pages[slug] || {}), ...(dict.pages[slug] || {}) };
}

/** 简化取值：t('home.heroTitle') */
export function translator(lang) {
  const dict = getDict(lang);
  return (path, fallback = '') => {
    const value = path.split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), dict);
    return value === undefined ? fallback || path : value;
  };
}

export { LANGS, DEFAULT_LANG };

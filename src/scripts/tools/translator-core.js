/**
 * 翻译工具的纯逻辑：字符计数、本地语言检测、历史记录整理。
 * 不接触 DOM，便于单元测试。
 */

export const HISTORY_KEY = 'toolwild.translator.history.v1';
export const HISTORY_LIMIT = 8;

/** 按 Unicode 码点计数，与 DeepL / Google 的计费口径一致（代理对算 1 个字符） */
export function countChars(text) {
  return Array.from(String(text || '')).length;
}

const LATIN_WORDS = {
  en: ['the', 'and', 'is', 'are', 'to', 'of', 'you', 'that', 'it', 'with', 'for', 'this', 'have', 'not', 'was'],
  es: ['el', 'la', 'de', 'que', 'y', 'en', 'los', 'se', 'por', 'con', 'una', 'para', 'es', 'no', 'las'],
  fr: ['le', 'la', 'les', 'de', 'et', 'est', 'que', 'pour', 'dans', 'une', 'des', 'pas', 'vous', 'avec', 'sur'],
  de: ['der', 'die', 'und', 'ist', 'das', 'nicht', 'mit', 'sich', 'auf', 'ein', 'eine', 'zu', 'den', 'von', 'wir'],
  pt: ['o', 'a', 'de', 'que', 'e', 'do', 'da', 'em', 'para', 'uma', 'os', 'as', 'não', 'com', 'por'],
  it: ['il', 'la', 'di', 'che', 'e', 'per', 'una', 'sono', 'con', 'non', 'gli', 'del', 'della', 'questo', 'più'],
  nl: ['de', 'het', 'een', 'en', 'van', 'is', 'dat', 'op', 'te', 'niet', 'voor', 'met', 'zijn', 'aan', 'ook'],
  pl: ['i', 'w', 'nie', 'na', 'z', 'do', 'że', 'jest', 'się', 'to', 'dla', 'od', 'tak', 'jak', 'po'],
  tr: ['ve', 'bir', 'bu', 'için', 'ile', 'de', 'da', 'çok', 'olarak', 'gibi', 'daha', 'ama', 'her', 'ne', 'var'],
  id: ['yang', 'dan', 'di', 'ini', 'untuk', 'dengan', 'tidak', 'dari', 'akan', 'pada', 'adalah', 'itu', 'saya', 'kami', 'bisa'],
  ms: ['yang', 'dan', 'di', 'ini', 'untuk', 'dengan', 'tidak', 'dari', 'akan', 'pada', 'adalah', 'itu', 'saya', 'kami', 'boleh'],
  vi: ['và', 'của', 'là', 'có', 'không', 'trong', 'được', 'cho', 'một', 'những', 'với', 'này', 'đã', 'người', 'để'],
  ro: ['și', 'de', 'la', 'în', 'este', 'care', 'cu', 'pentru', 'nu', 'un', 'o', 'pe', 'din', 'să', 'mai'],
  cs: ['a', 'v', 'se', 'na', 'je', 'že', 'do', 'pro', 'to', 'jsou', 'není', 'ale', 'jako', 'od', 'by'],
  sv: ['och', 'att', 'det', 'som', 'en', 'på', 'är', 'för', 'med', 'inte', 'den', 'har', 'till', 'av', 'om'],
  da: ['og', 'at', 'det', 'som', 'en', 'på', 'er', 'for', 'med', 'ikke', 'den', 'har', 'til', 'af', 'om'],
  fi: ['ja', 'on', 'ei', 'että', 'se', 'kanssa', 'ole', 'tämä', 'hän', 'mutta', 'kun', 'niin', 'myös', 'voi', 'sen'],
  hu: ['a', 'az', 'és', 'hogy', 'nem', 'is', 'egy', 'van', 'azt', 'meg', 'csak', 'mint', 'még', 'ki', 'fel'],
};

const WORD_SETS = Object.fromEntries(
  Object.entries(LATIN_WORDS).map(([code, list]) => [code, new Set(list)]),
);

const SCRIPTS = [
  { code: 'ja', re: /[\u3040-\u30ff]/ },
  { code: 'ko', re: /[\uac00-\ud7af\u1100-\u11ff]/ },
  { code: 'zh', re: /[\u3400-\u4dbf\u4e00-\u9fff]/ },
  { code: 'ar', re: /[\u0600-\u06ff\u0750-\u077f]/ },
  { code: 'he', re: /[\u0590-\u05ff]/ },
  { code: 'th', re: /[\u0e00-\u0e7f]/ },
  { code: 'hi', re: /[\u0900-\u097f]/ },
  { code: 'el', re: /[\u0370-\u03ff]/ },
  { code: 'ru', re: /[\u0400-\u04ff]/ },
];

/**
 * 轻量语言检测：先看文字系统，再对拉丁语系做停用词打分。
 * 只用于输入时的即时提示；真正翻译时由供应商返回 detectedSource。
 * @returns {string} 站内语言代码，无法判断时返回 ''
 */
export function detectLanguage(text) {
  const sample = String(text || '').slice(0, 4000);
  if (!sample.trim()) return '';

  for (const { code, re } of SCRIPTS) {
    if (!re.test(sample)) continue;
    if (code === 'zh') return /[\u3040-\u30ff]/.test(sample) ? 'ja' : 'zh';
    if (code === 'ru') return /[іїєґ]/i.test(sample) ? 'uk' : 'ru';
    return code;
  }

  const lower = sample.toLowerCase();
  if (/[ăâđêôơư]/.test(lower) || /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(lower)) {
    return 'vi';
  }

  const tokens = lower.match(/[a-zà-öø-ÿąćęłńóśźżğışç]+/g) || [];
  if (!tokens.length) return '';

  let best = '';
  let bestScore = 0;
  for (const [code, set] of Object.entries(WORD_SETS)) {
    let score = 0;
    for (const t of tokens) if (set.has(t)) score += 1;
    if (score > bestScore) { best = code; bestScore = score; }
  }

  if (!bestScore) return 'en';
  const threshold = tokens.length <= 4 ? 1 : 2;
  return bestScore >= threshold ? best : 'en';
}

/** 校正供应商返回的代码（大小写、下划线变体） */
export function normalizeDetected(code, allowed = []) {
  const raw = String(code || '').replace('_', '-');
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const hit = allowed.find((c) => String(c).toLowerCase() === lower);
  if (hit) return hit;
  if (lower.startsWith('zh-hant') || lower === 'zt') return 'zh-TW';
  if (lower.startsWith('zh')) return 'zh';
  if (lower === 'iw') return 'he';
  return allowed.find((c) => String(c).toLowerCase().split('-')[0] === lower.split('-')[0]) || '';
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/** 过滤 localStorage 里可能损坏或被手工改过的历史记录 */
export function sanitizeHistory(value, limit = HISTORY_LIMIT) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const text = cleanText(item.text, 5000);
    const outText = cleanText(item.out, 20000);
    if (!text || !outText) continue;
    const id = String(item.id || `${item.at || 0}`);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      at: Number(item.at) || 0,
      from: String(item.from || 'auto').slice(0, 12),
      to: String(item.to || '').slice(0, 12),
      provider: String(item.provider || '').slice(0, 16),
      text,
      out: outText,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** 新记录置顶、去重、截断 */
export function pushHistory(list, item, limit = HISTORY_LIMIT) {
  const next = [item, ...sanitizeHistory(list, limit).filter((x) => x.id !== item.id)];
  return next.slice(0, limit);
}

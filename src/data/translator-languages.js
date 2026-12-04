/**
 * 翻译语言表（唯一真相源：页面下拉框、服务端校验、供应商映射共用）
 *
 * code      站内统一代码（BCP-47 风格，供前端选择与历史记录）
 * en / zh   语言名称（接口返回给页面做下拉选项）
 * deepl     DeepL 目标语言代码；deeplSource 为源语言代码（缺省同 deepl）
 * google    Google Cloud Translation 代码
 * libre     LibreTranslate 代码（实例/语言包不同可能缺失，缺失时该语言不可选）
 */
export const LANGUAGES = [
  { code: 'en', en: 'English', zh: '英语', deepl: 'EN', google: 'en', libre: 'en' },
  { code: 'zh', en: 'Chinese (Simplified)', zh: '简体中文', deepl: 'ZH', google: 'zh-CN', libre: 'zh' },
  { code: 'zh-TW', en: 'Chinese (Traditional)', zh: '繁体中文', deepl: 'ZH-HANT', deeplSource: 'ZH', google: 'zh-TW', libre: 'zt' },
  { code: 'ja', en: 'Japanese', zh: '日语', deepl: 'JA', google: 'ja', libre: 'ja' },
  { code: 'ko', en: 'Korean', zh: '韩语', deepl: 'KO', google: 'ko', libre: 'ko' },
  { code: 'es', en: 'Spanish', zh: '西班牙语', deepl: 'ES', google: 'es', libre: 'es' },
  { code: 'fr', en: 'French', zh: '法语', deepl: 'FR', google: 'fr', libre: 'fr' },
  { code: 'de', en: 'German', zh: '德语', deepl: 'DE', google: 'de', libre: 'de' },
  { code: 'pt', en: 'Portuguese', zh: '葡萄牙语', deepl: 'PT', google: 'pt', libre: 'pt' },
  { code: 'it', en: 'Italian', zh: '意大利语', deepl: 'IT', google: 'it', libre: 'it' },
  { code: 'ru', en: 'Russian', zh: '俄语', deepl: 'RU', google: 'ru', libre: 'ru' },
  { code: 'uk', en: 'Ukrainian', zh: '乌克兰语', deepl: 'UK', google: 'uk', libre: 'uk' },
  { code: 'nl', en: 'Dutch', zh: '荷兰语', deepl: 'NL', google: 'nl', libre: 'nl' },
  { code: 'pl', en: 'Polish', zh: '波兰语', deepl: 'PL', google: 'pl', libre: 'pl' },
  { code: 'sv', en: 'Swedish', zh: '瑞典语', deepl: 'SV', google: 'sv', libre: 'sv' },
  { code: 'da', en: 'Danish', zh: '丹麦语', deepl: 'DA', google: 'da', libre: 'da' },
  { code: 'fi', en: 'Finnish', zh: '芬兰语', deepl: 'FI', google: 'fi', libre: 'fi' },
  { code: 'cs', en: 'Czech', zh: '捷克语', deepl: 'CS', google: 'cs', libre: 'cs' },
  { code: 'el', en: 'Greek', zh: '希腊语', deepl: 'EL', google: 'el', libre: 'el' },
  { code: 'ro', en: 'Romanian', zh: '罗马尼亚语', deepl: 'RO', google: 'ro', libre: 'ro' },
  { code: 'hu', en: 'Hungarian', zh: '匈牙利语', deepl: 'HU', google: 'hu', libre: 'hu' },
  { code: 'tr', en: 'Turkish', zh: '土耳其语', deepl: 'TR', google: 'tr', libre: 'tr' },
  { code: 'ar', en: 'Arabic', zh: '阿拉伯语', deepl: 'AR', google: 'ar', libre: 'ar' },
  { code: 'hi', en: 'Hindi', zh: '印地语', deepl: 'HI', google: 'hi', libre: 'hi' },
  { code: 'th', en: 'Thai', zh: '泰语', deepl: 'TH', google: 'th', libre: 'th' },
  { code: 'vi', en: 'Vietnamese', zh: '越南语', deepl: 'VI', google: 'vi', libre: 'vi' },
  { code: 'id', en: 'Indonesian', zh: '印尼语', deepl: 'ID', google: 'id', libre: 'id' },
  { code: 'ms', en: 'Malay', zh: '马来语', deepl: 'MS', google: 'ms', libre: 'ms' },
  { code: 'he', en: 'Hebrew', zh: '希伯来语', deepl: 'HE', google: 'iw', libre: 'he' },
];

export const BY_CODE = Object.fromEntries(LANGUAGES.map((l) => [l.code, l]));

/** 统一代码（精确匹配优先，其次忽略大小写）；未知返回 null */
export function getLanguage(code) {
  const raw = String(code || '');
  if (BY_CODE[raw]) return BY_CODE[raw];
  const lower = raw.toLowerCase();
  return LANGUAGES.find((l) => l.code.toLowerCase() === lower) || null;
}

/** 某个供应商下的语言代码；不支持返回 null
 *  role = 'source' 时使用源语言代码（如 DeepL 的繁体中文只能作目标语言）
 */
export function providerCode(lang, provider, role = 'target') {
  if (!lang) return null;
  if (provider === 'deepl') return (role === 'source' && lang.deeplSource) || lang.deepl || null;
  if (provider === 'google' || provider === 'google-free') return lang.google || null;
  if (provider === 'libre') return lang.libre || null;
  return null;
}

/** 某供应商支持的站内语言代码列表（用于页面下拉框） */
export function languagesFor(provider) {
  return LANGUAGES.filter((l) => providerCode(l, provider, 'target') && providerCode(l, provider, 'source'));
}

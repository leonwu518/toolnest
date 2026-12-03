/**
 * 翻译供应商适配层
 *
 * 统一输入输出，屏蔽 DeepL / Google / LibreTranslate 的差异。
 * 密钥只在这里读取，调用方（路由）不会把密钥写进响应或日志。
 */
import { LANGUAGES, providerCode } from './languages.js';

export class ProviderError extends Error {
  constructor(code, status = 502, detail = '') {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

const LABELS = { deepl: 'DeepL', google: 'Google Translate', libre: 'LibreTranslate' };

/** 读取环境变量，决定当前启用哪家供应商；未配置返回 null */
export function resolveProvider(env = {}) {
  const pick = (id) => {
    if (id === 'deepl' && env.DEEPL_API_KEY) {
      return { id, label: LABELS.deepl, apiKey: env.DEEPL_API_KEY, endpoint: env.DEEPL_API_URL || '' };
    }
    if (id === 'google' && env.GOOGLE_TRANSLATE_API_KEY) {
      return { id, label: LABELS.google, apiKey: env.GOOGLE_TRANSLATE_API_KEY, endpoint: env.GOOGLE_TRANSLATE_URL || '' };
    }
    if (id === 'libre' && env.LIBRETRANSLATE_URL) {
      return {
        id, label: LABELS.libre,
        endpoint: env.LIBRETRANSLATE_URL.replace(/\/+$/, ''),
        apiKey: env.LIBRETRANSLATE_API_KEY || '',
      };
    }
    return null;
  };

  const wanted = String(env.TRANSLATE_PROVIDER || 'auto').toLowerCase();
  if (wanted !== 'auto') return pick(wanted);
  return pick('deepl') || pick('google') || pick('libre');
}

/** 供应商代码 → 站内代码（用于回填自动检测结果） */
function fromProviderCode(provider, code) {
  if (!code) return '';
  const upper = String(code).toUpperCase();
  const hit = LANGUAGES.find((l) => {
    if (provider === 'deepl') return l.deepl === upper || l.deeplSource === upper;
    const c = provider === 'google' ? l.google : l.libre;
    return String(c).toLowerCase() === String(code).toLowerCase();
  });
  return hit ? hit.code : '';
}

/** Google v2 返回的是 HTML 转义文本，必须还原成纯文本 */
export function decodeEntities(str) {
  return String(str)
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

async function readError(res) {
  try {
    const text = await res.text();
    return text.slice(0, 300);
  } catch {
    return '';
  }
}

/** 调用供应商。caller 负责超时；网络异常统一抛 ProviderError('provider_error') */
export async function callProvider(provider, { text, source, target, signal }) {
  const targetEntry = LANGUAGES.find((l) => l.code === target);
  if (!targetEntry || !providerCode(targetEntry, provider.id, 'target')) {
    throw new ProviderError('unsupported_language', 400);
  }

  if (provider.id === 'deepl') {
    const key = provider.apiKey;
    const endpoint = provider.endpoint || (key.endsWith(':fx') ? 'https://api-free.deepl.com/v2/translate' : 'https://api.deepl.com/v2/translate');
    const body = { text: [text], target_lang: providerCode(targetEntry, 'deepl', 'target') };
    const srcEntry = LANGUAGES.find((l) => l.code === source);
    if (srcEntry) body.source_lang = providerCode(srcEntry, 'deepl', 'source');

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `DeepL-Auth-Key ${key}` },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw new ProviderError(res.status === 429 ? 'rate_limited' : 'provider_error', 502, await readError(res));
    const data = await res.json();
    const item = data?.translations?.[0];
    if (!item?.text) throw new ProviderError('provider_error', 502, 'empty translation');
    return {
      translation: item.text,
      detectedSource: fromProviderCode('deepl', item.detected_source_language),
    };
  }

  if (provider.id === 'google') {
    const endpoint = provider.endpoint || 'https://translation.googleapis.com/language/translate/v2';
    const url = new URL(endpoint);
    url.searchParams.set('key', provider.apiKey);
    const body = { q: text, target: providerCode(targetEntry, 'google', 'target'), format: 'text' };
    const srcEntry = LANGUAGES.find((l) => l.code === source);
    if (srcEntry) body.source = providerCode(srcEntry, 'google', 'source');

    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw new ProviderError(res.status === 429 ? 'rate_limited' : 'provider_error', 502, await readError(res));
    const data = await res.json();
    const item = data?.data?.translations?.[0];
    if (!item?.translatedText) throw new ProviderError('provider_error', 502, 'empty translation');
    return {
      translation: decodeEntities(item.translatedText),
      detectedSource: fromProviderCode('google', item.detectedSourceLanguage),
    };
  }

  if (provider.id === 'libre') {
    const body = {
      q: text,
      source: source || 'auto',
      target: providerCode(targetEntry, 'libre', 'target'),
      format: 'text',
    };
    const srcEntry = LANGUAGES.find((l) => l.code === source);
    if (srcEntry) body.source = providerCode(srcEntry, 'libre', 'source');
    if (provider.apiKey) body.api_key = provider.apiKey;

    const res = await fetch(`${provider.endpoint}/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw new ProviderError(res.status === 429 ? 'rate_limited' : 'provider_error', 502, await readError(res));
    const data = await res.json();
    if (!data?.translatedText) throw new ProviderError('provider_error', 502, 'empty translation');
    return {
      translation: data.translatedText,
      detectedSource: fromProviderCode('libre', data?.detectedLanguage?.language),
    };
  }

  throw new ProviderError('not_configured', 503);
}

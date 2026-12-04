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

const LABELS = {
  deepl: 'DeepL',
  google: 'Google Translate',
  libre: 'LibreTranslate',
  'google-free': 'Google Translate',
};

/** 无需密钥的兜底服务商：任何环境下都能直接工作，避免「页面在、翻译不可用」 */
export const FREE_PROVIDER_ID = 'google-free';

/** 读取环境变量，决定当前启用哪家供应商；未配置返回 null */
export function resolveProvider(env = {}) {
  const pick = (id) => {
    if (id === FREE_PROVIDER_ID) {
      if (String(env.TRANSLATE_FREE_FALLBACK || '').toLowerCase() === 'off') return null;
      return { id, label: LABELS[id], free: true };
    }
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
  return pick('deepl') || pick('google') || pick('libre') || pick(FREE_PROVIDER_ID);
}

/** 供应商代码 → 站内代码（用于回填自动检测结果） */
function fromProviderCode(provider, code) {
  if (!code) return '';
  const upper = String(code).toUpperCase();
  const hit = LANGUAGES.find((l) => {
    if (provider === 'deepl') return l.deepl === upper || l.deeplSource === upper;
    const c = provider === 'libre' ? l.libre : l.google;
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

/* ---------------------------------------------------------------------------
 * 免费兜底通道（无需密钥）
 *
 * 使用 Google 翻译网页端同一套公开接口（client=gtx），不发送任何密钥。
 * 它在正式商业场景下没有 SLA，因此只作为「未配置官方 API 时的兜底」：
 * 配置了 DeepL / Google Cloud / LibreTranslate 任一官方通道后会自动让位。
 * 长文本按段落/句子切块串行请求，避免单次 URL 或请求体超限。
 * ------------------------------------------------------------------------- */

const FREE_HOSTS = [
  'https://translate.googleapis.com/translate_a/single',
  'https://translate.google.com/translate_a/single',
  'https://translate.googleapis.cn/translate_a/single',
];
const FREE_CHUNK_CHARS = 1800;

/** 把长文本切成 ≤ max 的块，块内保留原始空白，便于拼回时还原换行 */
export function splitForFree(text, max = FREE_CHUNK_CHARS) {
  const chunks = [];
  let rest = String(text);
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = -1;
    // 优先在段落/句子边界断开
    const boundary = head.match(/[\s\S]*[。！？!?.\n]/);
    if (boundary && boundary[0].length >= max * 0.4) cut = boundary[0].length;
    if (cut < 0) {
      const space = head.lastIndexOf(' ');
      cut = space > max * 0.4 ? space + 1 : max;
    }
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) chunks.push(rest);
  return chunks.length ? chunks : [''];
}

/** 解析 gtx 响应：dj=1 时是 { sentences: [...], src }，否则是嵌套数组 */
export function parseFreePayload(data, fallbackText = '') {
  if (data && typeof data === 'object' && Array.isArray(data.sentences)) {
    const translation = data.sentences.map((s) => (s && typeof s.trans === 'string' ? s.trans : '')).join('');
    return { translation: translation || fallbackText, detectedSource: data.src || '' };
  }
  if (Array.isArray(data) && Array.isArray(data[0])) {
    const translation = data[0].map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : '')).join('');
    return { translation: translation || fallbackText, detectedSource: typeof data[2] === 'string' ? data[2] : '' };
  }
  throw new ProviderError('provider_error', 502, 'unexpected free payload');
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal && signal.aborted) { reject(new ProviderError('timeout', 504)); return; }
  const timer = setTimeout(resolve, ms);
  if (signal && typeof signal.addEventListener === 'function') {
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(new ProviderError('timeout', 504)); }, { once: true });
  }
});

async function callFreeOnce({ text, source, targetCode, signal, hostIndex }) {
  const url = new URL(FREE_HOSTS[hostIndex % FREE_HOSTS.length]);
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', source || 'auto');
  url.searchParams.set('tl', targetCode);
  url.searchParams.set('dt', 't');
  url.searchParams.set('dj', '1');
  url.searchParams.set('ie', 'UTF-8');
  url.searchParams.set('oe', 'UTF-8');

  const body = new URLSearchParams();
  body.set('q', text);

  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
      Accept: '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    body: body.toString(),
    signal,
  });

  if (!res.ok) {
    const detail = await readError(res);
    // 429/403/5xx 通常是机房出口被临时限流或抖动，换入口重试即可；对用户不能说成「你的网络太频繁」
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      throw new ProviderError('provider_busy', 503, `free ${res.status} ${detail}`);
    }
    if (res.status === 400) throw new ProviderError('unsupported_language', 400, detail);
    throw new ProviderError('provider_error', 502, `free ${res.status} ${detail}`);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    throw new ProviderError('provider_busy', 503, 'free invalid json');
  }
  const parsed = parseFreePayload(data, '');
  if (!parsed.translation) throw new ProviderError('provider_busy', 503, 'free empty');
  return parsed;
}

/** 两轮并发入口竞速：机房出口被限流时，不同连接偶尔会落到可用 IP 上 */
async function callFreeResilient({ text, source, targetCode, signal }) {
  const indexes = FREE_HOSTS.map((_, i) => i);
  let last = null;

  for (let wave = 0; wave < 2; wave += 1) {
    if (wave > 0) {
      try {
        await sleep(700, signal);
      } catch (e) {
        throw e;
      }
    }
    try {
      return await Promise.any(indexes.map((hostIndex) => callFreeOnce({
        text, source, targetCode, signal, hostIndex,
      })));
    } catch (err) {
      const errors = (err && err.errors) || [err];
      last = errors[errors.length - 1] || err;
      if (errors.some((e) => e instanceof ProviderError && e.code === 'unsupported_language')) {
        throw new ProviderError('unsupported_language', 400);
      }
      if (errors.some((e) => e && e.name === 'AbortError')) throw new ProviderError('timeout', 504);
    }
  }
  throw new ProviderError('provider_busy', 503, String((last && last.detail) || (last && last.message) || ''));
}


/* ---------------------------------------------------------------------------
 * 可选第二通道：Cloudflare Workers AI（在 Pages 里绑定变量名 AI 即生效）
 *
 * m2m100 需要显式源语言，调用方会带上浏览器端检测出的语言作为提示。
 * 它不依赖外部接口，不会被机房出口限流影响，适合作为免费通道的兜底。
 * ------------------------------------------------------------------------- */
/* m2m100 要的是语言全名（"chinese"），不是 ISO 码；简繁都归到 chinese */
const M2M_NAMES = { zh: 'chinese', 'zh-CN': 'chinese', 'zh-TW': 'chinese' };
const AI_CHUNK_CHARS = 900;
const AI_TIMEOUT_MS = 12000;

function m2mName(code) {
  if (!code) return '';
  if (M2M_NAMES[code]) return M2M_NAMES[code];
  const hit = LANGUAGES.find((l) => l.code === code);
  if (!hit) return '';
  return String(hit.en).replace(/\s*\([^)]*\)\s*/g, ' ').trim().toLowerCase();
}

export function hasWorkersAI(env = {}) {
  return Boolean(env && env.AI && typeof env.AI.run === 'function');
}

export const AI_MODELS = {
  m2m: '@cf/meta/m2m100-1.2b',
  llm: '@cf/meta/llama-3.1-8b-instruct',
};

function cleanLlmOutput(text) {
  let out = String(text || '').trim();
  // 模型偶尔会加「Translation:」前缀或包裹引号，去掉
  out = out.replace(/^(translation|译文|翻譯|translated text)\s*[:：]\s*/i, '');
  out = out.replace(/^["'“”「『](.*)["'“”」』]$/s, '$1');
  return out.trim();
}

async function runLlm(env, text, sourceName, targetName) {
  const messages = [
    {
      role: 'system',
      content: 'You are a professional translation engine. Translate the text the user sends. '
        + 'Output only the translation itself, with no notes, explanations, quotation marks or labels. '
        + 'Keep line breaks and paragraph structure.',
    },
    { role: 'user', content: `Translate from ${sourceName} to ${targetName}:\n\n${text}` },
  ];

  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ProviderError('provider_busy', 503, 'workers-ai timeout')), AI_TIMEOUT_MS);
  });
  try {
    const out = await Promise.race([
      env.AI.run(AI_MODELS.llm, { messages, max_tokens: 2048, temperature: 0.2 }),
      guard,
    ]);
    const translation = cleanLlmOutput(typeof out === 'string' ? out : (out && out.response));
    if (!translation) throw new ProviderError('provider_busy', 503, 'workers-ai empty');
    return translation;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 单块推理，带超时；模型不支持该语言时抛 unsupported_language */
async function runM2M(env, text, sourceName, targetName) {
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ProviderError('provider_busy', 503, 'workers-ai timeout')), AI_TIMEOUT_MS);
  });
  try {
    const out = await Promise.race([
      env.AI.run('@cf/meta/m2m100-1.2b', {
        text,
        source_lang: sourceName,
        target_lang: targetName,
      }),
      guard,
    ]);
    const translation = typeof out === 'string' ? out : (out && (out.translated_text || out.text)) || '';
    if (!translation || !String(translation).trim()) {
      throw new ProviderError('provider_busy', 503, 'workers-ai empty');
    }
    return String(translation);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Cloudflare Workers AI 兜底：在 Pages 里绑定变量名 AI 即生效。
 *
 * 优点是完全不经过外部接口，不受机房出口 IP 限流影响；
 * 代价是 m2m100 质量低于 Google/DeepL，且单次上下文有限，所以按 900 字符切块。
 */
export async function callWorkersAI(env, { text, source, target, model }) {
  if (!hasWorkersAI(env)) throw new ProviderError('not_configured', 503);
  const targetName = m2mName(target);
  if (!targetName) throw new ProviderError('unsupported_language', 400);
  const sourceName = m2mName(source) || 'english';
  const useLlm = model === AI_MODELS.llm;

  const chunks = splitForFree(text, useLlm ? 1200 : AI_CHUNK_CHARS);
  const parts = [];
  for (const chunk of chunks) {
    if (!chunk.trim()) {
      parts.push(chunk);
      continue;
    }
    parts.push(useLlm
      ? await runLlm(env, chunk, sourceName, targetName)
      : await runM2M(env, chunk, sourceName, targetName));
  }
  const translation = parts.join('');
  if (!translation.trim()) throw new ProviderError('provider_error', 502, 'workers-ai empty');
  return { translation, detectedSource: source || '' };
}

async function callFree({ text, source, target, signal }) {
  const targetEntry = LANGUAGES.find((l) => l.code === target);
  const targetCode = providerCode(targetEntry, 'google-free', 'target');
  if (!targetCode) throw new ProviderError('unsupported_language', 400);
  const srcEntry = LANGUAGES.find((l) => l.code === source);
  const sourceCode = srcEntry ? providerCode(srcEntry, 'google-free', 'source') : '';

  const chunks = splitForFree(text);
  let out = '';
  let detected = '';

  for (const chunk of chunks) {
    const core = chunk.trim();
    if (!core) { out += chunk; continue; }
    const lead = chunk.slice(0, chunk.indexOf(core));
    const trail = chunk.slice(lead.length + core.length);
    const parsed = await callFreeResilient({
      text: core,
      source: sourceCode,
      targetCode,
      signal,
    });
    out += lead + parsed.translation.trim() + trail;
    if (!detected && parsed.detectedSource) detected = parsed.detectedSource;
  }

  if (!out.trim()) throw new ProviderError('provider_error', 502, 'free empty translation');
  return { translation: out, detectedSource: fromProviderCode('google', detected) || detected };
}

/** 调用供应商。caller 负责超时；网络异常统一抛 ProviderError('provider_error') */
export async function callProvider(provider, { text, source, target, signal }) {
  const targetEntry = LANGUAGES.find((l) => l.code === target);
  if (!targetEntry || !providerCode(targetEntry, provider.id, 'target')) {
    throw new ProviderError('unsupported_language', 400);
  }

  if (provider.id === FREE_PROVIDER_ID) {
    return callFree({ text, source, target, signal });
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

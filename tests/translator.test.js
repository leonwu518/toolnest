import test from 'node:test';
import assert from 'node:assert/strict';

import { onRequestGet, onRequestPost, statusPayload } from '../functions/api/translate.js';
import { resetRateLimit } from '../functions/_lib/rate-limit.js';
import {
  countChars, detectLanguage, normalizeDetected, sanitizeHistory, pushHistory,
} from '../src/scripts/tools/translator-core.js';

/* ---------------- 纯逻辑 ---------------- */

test('countChars 按码点计数，emoji 与中文都不重复计', () => {
  assert.equal(countChars('你好'), 2);
  assert.equal(countChars('hello'), 5);
  assert.equal(countChars('👨‍👩‍👧'), 5); // ZWJ 家庭：5 个码点，与供应商计费口径一致
  assert.equal(countChars(''), 0);
});

test('detectLanguage 识别主要文字系统', () => {
  assert.equal(detectLanguage('今天天气很好，我们去公园散步。'), 'zh');
  assert.equal(detectLanguage('今日はとても良い天気ですね。'), 'ja');
  assert.equal(detectLanguage('오늘 날씨가 정말 좋네요.'), 'ko');
  assert.equal(detectLanguage('Сегодня хорошая погода.'), 'ru');
  assert.equal(detectLanguage('Сьогодні гарна погода, їдемо до Києва.'), 'uk');
  assert.equal(detectLanguage('الطقس جميل اليوم.'), 'ar');
  assert.equal(detectLanguage('วันนี้อากาศดีมาก'), 'th');
  assert.equal(detectLanguage('आज मौसम बहुत अच्छा है।'), 'hi');
  assert.equal(detectLanguage(''), '');
});

test('detectLanguage 对拉丁语系用停用词区分', () => {
  assert.equal(detectLanguage('The weather is nice and we are going to the park with the children.'), 'en');
  assert.equal(detectLanguage('El tiempo es muy bueno y vamos al parque con los niños.'), 'es');
  assert.equal(detectLanguage('Le temps est très beau et nous allons au parc avec les enfants.'), 'fr');
  assert.equal(detectLanguage('Das Wetter ist sehr schön und wir gehen mit den Kindern in den Park.'), 'de');
  assert.equal(detectLanguage('Hôm nay thời tiết rất đẹp và chúng tôi đi công viên.'), 'vi');
});

test('normalizeDetected 归一化供应商返回的代码', () => {
  assert.equal(normalizeDetected('ZH-HANT', ['en', 'zh', 'zh-TW']), 'zh-TW');
  assert.equal(normalizeDetected('zh-CN', ['en', 'zh']), 'zh');
  assert.equal(normalizeDetected('iw', ['en', 'he']), 'he');
  assert.equal(normalizeDetected('EN', ['en', 'zh']), 'en');
  assert.equal(normalizeDetected('xx', ['en']), '');
});

test('sanitizeHistory 过滤损坏记录并去重', () => {
  const list = sanitizeHistory([
    { id: 'a', at: 1, from: 'en', to: 'zh', text: 'hi', out: '你好' },
    { id: 'a', at: 2, from: 'en', to: 'zh', text: 'dup', out: '重复' },
    { id: 'b', text: '', out: 'x' },
    null,
    { id: 'c', at: 3, from: 'zh', to: 'en', text: '你好', out: 'hello' },
  ]);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((x) => x.id), ['a', 'c']);
});

test('pushHistory 置顶、裁剪到上限', () => {
  let list = [];
  for (let i = 0; i < 12; i += 1) {
    list = pushHistory(list, { id: String(i), at: i, from: 'en', to: 'zh', text: 't', out: 'o' }, 8);
  }
  assert.equal(list.length, 8);
  assert.equal(list[0].id, '11');
});

/* ---------------- 接口 ---------------- */

const baseEnv = () => ({ DEEPL_API_KEY: 'test-key:fx' });

function postRequest(body, { ip = '203.0.113.7', contentType = 'application/json' } = {}) {
  return new Request('https://www.toolwild.com/api/translate', {
    method: 'POST',
    headers: { 'content-type': contentType, 'CF-Connecting-IP': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function withFetch(mock, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  return Promise.resolve(fn()).finally(() => { globalThis.fetch = original; });
}

test('GET 状态：显式关闭免费兜底且无密钥时 configured=false，仍返回语言表', async () => {
  const res = await onRequestGet({ env: { TRANSLATE_FREE_FALLBACK: 'off' } });
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.configured, false);
  assert.equal(data.provider, null);
  assert.ok(data.languages.length >= 20);
  assert.equal(data.maxChars, 5000);
});

test('GET 状态：配置 DeepL 后只暴露该供应商支持的语言', async () => {
  const data = statusPayload({ DEEPL_API_KEY: 'k:fx' });
  assert.equal(data.configured, true);
  assert.equal(data.provider, 'deepl');
  assert.ok(data.languages.some((l) => l.code === 'zh'));
  assert.ok(data.languages.every((l) => l.code !== 'xx'));
});

test('未配置密钥且关闭免费兜底：返回 503，且不产生任何译文', async () => {
  const res = await onRequestPost({
    request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }),
    env: { TRANSLATE_FREE_FALLBACK: 'off' },
  });
  const data = await res.json();
  assert.equal(res.status, 503);
  assert.equal(data.error, 'not_configured');
  assert.equal(data.translation, undefined);
  assert.equal(data.ok, false);
});

test('DeepL：请求打到 api-free，密钥不出现在响应里', async () => {
  resetRateLimit();
  let captured = null;
  await withFetch(async (url, init) => {
    captured = { url: String(url), init };
    return new Response(JSON.stringify({
      translations: [{ detected_source_language: 'EN', text: '你好' }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.1' }),
      env: baseEnv(),
    });
    const raw = await res.clone().text();
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, '你好');
    assert.equal(data.detectedSource, 'en');
    assert.ok(!raw.includes('test-key'));
  });
  assert.match(captured.url, /api-free\.deepl\.com\/v2\/translate/);
  assert.equal(captured.init.headers.Authorization, 'DeepL-Auth-Key test-key:fx');
  const body = JSON.parse(captured.init.body);
  assert.deepEqual(body.text, ['hello']);
  assert.equal(body.target_lang, 'ZH');
  assert.equal(body.source_lang, undefined);
});

test('DeepL：付费 key 走 api.deepl.com，并带上源语言', async () => {
  resetRateLimit();
  let captured = null;
  await withFetch(async (url, init) => {
    captured = { url: String(url), init };
    return new Response(JSON.stringify({ translations: [{ text: 'Hello' }] }), { status: 200 });
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: '你好', source: 'zh', target: 'en' }, { ip: '198.51.100.2' }),
      env: { DEEPL_API_KEY: 'paid-key' },
    });
    assert.equal(res.status, 200);
  });
  assert.match(captured.url, /^https:\/\/api\.deepl\.com\/v2\/translate$/);
  assert.equal(JSON.parse(captured.init.body).source_lang, 'ZH');
});

test('Google：还原 HTML 实体，密钥只在服务端 URL 中', async () => {
  resetRateLimit();
  let captured = null;
  await withFetch(async (url, init) => {
    captured = { url: String(url), init };
    return new Response(JSON.stringify({
      data: { translations: [{ translatedText: 'It&#39;s a &quot;test&quot; &amp; more', detectedSourceLanguage: 'zh-CN' }] },
    }), { status: 200 });
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: '测试', source: 'auto', target: 'en' }, { ip: '198.51.100.3' }),
      env: { GOOGLE_TRANSLATE_API_KEY: 'g-key' },
    });
    const raw = await res.clone().text();
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, 'It\'s a "test" & more');
    assert.equal(data.detectedSource, 'zh');
    assert.ok(!raw.includes('g-key'));
  });
  assert.match(captured.url, /translation\.googleapis\.com/);
  assert.match(captured.url, /key=g-key/);
  const body = JSON.parse(captured.init.body);
  assert.equal(body.target, 'en');
  assert.equal(body.q, '测试');
});

test('LibreTranslate：调用自建实例的 /translate，可选 api_key', async () => {
  resetRateLimit();
  let captured = null;
  await withFetch(async (url, init) => {
    captured = { url: String(url), init };
    return new Response(JSON.stringify({
      translatedText: 'Bonjour', detectedLanguage: { language: 'en', confidence: 90 },
    }), { status: 200 });
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'Hello', source: 'auto', target: 'fr' }, { ip: '198.51.100.4' }),
      env: { TRANSLATE_PROVIDER: 'libre', LIBRETRANSLATE_URL: 'https://lt.example.com/', LIBRETRANSLATE_API_KEY: 'lt-key' },
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, 'Bonjour');
    assert.equal(data.detectedSource, 'en');
  });
  assert.equal(captured.url, 'https://lt.example.com/translate');
  assert.equal(JSON.parse(captured.init.body).api_key, 'lt-key');
});

test('超出字符上限：413，且不调用供应商', async () => {
  resetRateLimit();
  let called = false;
  await withFetch(async () => { called = true; return new Response('{}'); }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'a'.repeat(101), source: 'auto', target: 'zh' }, { ip: '198.51.100.5' }),
      env: { ...baseEnv(), TRANSLATE_MAX_CHARS: '100' },
    });
    const data = await res.json();
    assert.equal(res.status, 413);
    assert.equal(data.error, 'too_long');
    assert.equal(called, false);
  });
});

test('源语言与目标语言相同：400', async () => {
  resetRateLimit();
  const res = await onRequestPost({
    request: postRequest({ text: 'hello', source: 'en', target: 'en' }, { ip: '198.51.100.6' }),
    env: baseEnv(),
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'same_language');
});

test('未知语言：400', async () => {
  resetRateLimit();
  const res = await onRequestPost({
    request: postRequest({ text: 'hello', source: 'auto', target: 'klingon' }, { ip: '198.51.100.7' }),
    env: baseEnv(),
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'unsupported_language');
});

test('限流：超过窗口上限返回 429', async () => {
  resetRateLimit();
  await withFetch(async () => new Response(JSON.stringify({ translations: [{ text: '你好' }] }), { status: 200 }), async () => {
    const env = { ...baseEnv(), TRANSLATE_RATE_LIMIT: '2', TRANSLATE_RATE_WINDOW: '600' };
    const make = () => onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.8' }),
      env,
    });
    assert.equal((await make()).status, 200);
    assert.equal((await make()).status, 200);
    const third = await make();
    assert.equal(third.status, 429);
    const data = await third.json();
    assert.equal(data.error, 'rate_limited');
    assert.ok(data.retryAfter > 0);
  });
});

test('供应商 5xx：502，错误信息不泄露上游细节', async () => {
  resetRateLimit();
  await withFetch(async () => new Response('upstream secret detail', { status: 500 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.9' }),
      env: baseEnv(),
    });
    const raw = await res.text();
    assert.equal(res.status, 502);
    assert.ok(raw.includes('provider_error'));
    assert.ok(!raw.includes('secret detail'));
  });
});

test('供应商超时：504', async () => {
  resetRateLimit();
  await withFetch(async () => {
    const err = new Error('aborted');
    err.name = 'AbortError';
    throw err;
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.10' }),
      env: baseEnv(),
    });
    assert.equal(res.status, 504);
    assert.equal((await res.json()).error, 'timeout');
  });
});

test('非 JSON 请求：415；损坏 JSON：400', async () => {
  resetRateLimit();
  const res = await onRequestPost({
    request: postRequest({ text: 'hello' }, { ip: '198.51.100.11', contentType: 'text/plain' }),
    env: baseEnv(),
  });
  assert.equal(res.status, 415);

  const bad = await onRequestPost({
    request: postRequest('not-json', { ip: '198.51.100.12' }),
    env: baseEnv(),
  });
  assert.equal(bad.status, 400);
});

test('空文本：400', async () => {
  resetRateLimit();
  const res = await onRequestPost({
    request: postRequest({ text: '   ', source: 'auto', target: 'zh' }, { ip: '198.51.100.13' }),
    env: baseEnv(),
  });
  assert.equal(res.status, 400);
});

/* ---------------- 免费兜底通道 ---------------- */

const freeJson = (text, src = 'en') => new Response(
  JSON.stringify({ sentences: [{ trans: text, orig: 'x' }], src }),
  { status: 200, headers: { 'content-type': 'application/json' } },
);

test('未配置任何密钥：自动启用免费通道，服务可用', async () => {
  const data = statusPayload({});
  assert.equal(data.configured, true);
  assert.equal(data.provider, 'google-free');
  assert.equal(data.free, true);
  assert.equal(data.providerTier, 'free');
  assert.equal(data.languages.length, 29);
  assert.equal(statusPayload({ DEEPL_API_KEY: 'k' }).free, false);
});

test('免费通道：请求发往 gtx 公开接口，返回译文与检测语言', async () => {
  resetRateLimit();
  let captured = null;
  await withFetch(async (url, init) => {
    captured = { url: String(url), init };
    const q = new URLSearchParams(init.body).get('q');
    assert.ok(q === 'Hello world');
    return freeJson('你好，世界');
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'Hello world', source: 'auto', target: 'zh' }, { ip: '198.51.100.21' }),
      env: {},
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, '你好，世界');
    assert.equal(data.provider, 'google-free');
    assert.equal(data.detectedSource, 'en');
  });
  assert.match(captured.url, /(translate\.googleapis\.(com|cn)|translate\.google\.com)\/translate_a\/single/);
  assert.match(captured.url, /client=gtx/);
  assert.match(captured.url, /tl=zh-CN/);
  assert.equal(captured.init.headers['Content-Type'], 'application/x-www-form-urlencoded;charset=UTF-8');
});

test('免费通道：长文本分块请求，块间保留原换行', async () => {
  resetRateLimit();
  const long = `${'This is a sentence about testing. '.repeat(80)}\n\n第二段内容。`;
  const seen = [];
  await withFetch(async (url, init) => {
    const q = new URLSearchParams(init.body).get('q');
    seen.push(q);
    return freeJson(q.replace(/[^\n]/g, '译'));
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: long, source: 'en', target: 'zh' }, { ip: '198.51.100.22' }),
      env: {},
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.ok(seen.length >= 2, '长文本应拆成多块');
    assert.ok(seen.every((q) => q.length <= 1800), '单块不超过 1800 字符');
    assert.ok(data.translation.includes('\n\n'), '段落分隔应保留');
  });
});

test('免费通道：上游持续 429 → provider_busy（不冒充用户限流）', async () => {
  resetRateLimit();
  let hits = 0;
  await withFetch(async () => { hits += 1; return new Response('quota', { status: 429 }); }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.23' }),
      env: {},
    });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'provider_busy');
  });
  assert.equal(hits, 6, '两轮 × 三个入口，共 6 次尝试');
});

test('免费通道：首次 429、重试成功 → 正常返回译文', async () => {
  resetRateLimit();
  let hits = 0;
  await withFetch(async () => {
    hits += 1;
    if (hits === 1) return new Response('quota', { status: 429 });
    return freeJson('你好');
  }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.25' }),
      env: {},
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, '你好');
  });
  assert.ok(hits >= 2, '首个入口失败后其余入口应给出译文');
});

test('免费通道：异常响应 → provider_busy，不返回原文冒充译文', async () => {
  resetRateLimit();
  await withFetch(async () => new Response(JSON.stringify({ nope: 1 }), { status: 200 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.24' }),
      env: {},
    });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'provider_busy');
  });
});

test('翻译失败会退回限流额度，连续重试不会被自己锁死', async () => {
  resetRateLimit();
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    for (let i = 0; i < 3; i += 1) {
      await onRequestPost({
        request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.26' }),
        env: { TRANSLATE_RATE_LIMIT: '1' },
      });
    }
  });
  // 3 次失败全部退款；第 4 次仍应被允许进入限流判断（而不是直接 429）
  const res = await onRequestPost({
    request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.26' }),
    env: { TRANSLATE_RATE_LIMIT: '1' },
  });
  assert.notEqual(res.status, 429);
});

test('关闭免费兜底后仍优先官方通道；官方密钥存在时不走免费通道', async () => {
  assert.equal(statusPayload({ TRANSLATE_FREE_FALLBACK: 'off' }).configured, false);
  assert.equal(statusPayload({ DEEPL_API_KEY: 'k', TRANSLATE_FREE_FALLBACK: 'off' }).provider, 'deepl');
  assert.equal(statusPayload({ LIBRETRANSLATE_URL: 'https://lt.example.com' }).provider, 'libre');
});

test('自动检测与目标相同且原样返回：不冒充译文，明确报 same_language', async () => {
  resetRateLimit();
  await withFetch(async () => freeJson('这是一段中文。', 'zh'), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: '这是一段中文。', source: 'auto', target: 'zh' }, { ip: '198.51.100.31' }),
      env: {},
    });
    const data = await res.json();
    assert.equal(res.status, 400);
    assert.equal(data.error, 'same_language');
    assert.equal(data.detectedSource, 'zh');
  });
});

test('源语言显式指定时不做同语种拦截（保留供应商结果）', async () => {
  resetRateLimit();
  await withFetch(async () => freeJson('hello', 'en'), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'en', target: 'zh' }, { ip: '198.51.100.32' }),
      env: {},
    });
    assert.equal(res.status, 200);
  });
});

/* ---------------- Workers AI 兜底 ---------------- */

test('免费通道被限流且绑定了 Workers AI：改用本机模型翻译', async () => {
  resetRateLimit();
  const calls = [];
  const env = {
    AI: { run: async (model, args) => { calls.push([model, args]); return { translated_text: '你好' }; } },
  };
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh', hint: 'en' }, { ip: '198.51.100.41' }),
      env,
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, '你好');
    assert.equal(data.provider, 'workers-ai');
    assert.equal(data.detectedSource, 'en');
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '@cf/meta/m2m100-1.2b');
  assert.equal(calls[0][1].source_lang, 'english', 'm2m100 要语言全名而不是 ISO 码');
  assert.equal(calls[0][1].target_lang, 'chinese');
});

test('没有语言提示时不硬用 Workers AI（避免按错误源语言翻译）', async () => {
  resetRateLimit();
  let aiCalls = 0;
  const env = { AI: { run: async () => { aiCalls += 1; return { translated_text: 'x' }; } } };
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh' }, { ip: '198.51.100.42' }),
      env,
    });
    assert.equal(res.status, 503);
  });
  assert.equal(aiCalls, 0);
});


test('状态回显是否绑定了 Workers AI 兜底', async () => {
  assert.equal(statusPayload({}).aiFallback, false);
  assert.equal(statusPayload({ AI: { run: async () => ({}) } }).aiFallback, true);
  const res = await onRequestGet({ env: { AI: { run: async () => ({}) } } });
  assert.equal((await res.json()).aiFallback, true);
});

test('长文本走 Workers AI 时按 900 字符切块，且不丢空行', async () => {
  resetRateLimit();
  const sizes = [];
  const env = {
    AI: {
      run: async (_model, args) => {
        sizes.push(args.text.length);
        return { translated_text: args.text.replace(/[^\n]/g, '译') };
      },
    },
  };
  const long = `${'A sentence for chunk testing. '.repeat(60)}\n\n尾段。`;
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: long, source: 'en', target: 'zh' }, { ip: '198.51.100.43' }),
      env,
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.ok(sizes.length >= 2, '应切成多块');
    assert.ok(sizes.every((n) => n <= 900), '单块不超过 900 字符');
    assert.ok(data.translation.includes('\n\n'), '段落分隔应保留');
    assert.equal(data.viaFallback, true);
  });
});

test('transport=ai 可强制走本机模型，用于确认兜底链路', async () => {
  resetRateLimit();
  let mainCalls = 0;
  const env = { AI: { run: async () => ({ translated_text: '你好' }) } };
  await withFetch(async () => { mainCalls += 1; return new Response('should-not-be-called', { status: 500 }); }, async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh', hint: 'en', transport: 'ai' }, { ip: '198.51.100.44' }),
      env,
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.provider, 'workers-ai');
    assert.equal(data.translation, '你好');
  });
  assert.equal(mainCalls, 0, '强制 AI 时不应再打外部接口');
});

test('未绑定 AI 时 transport=ai 被忽略，仍走正常通道', async () => {
  resetRateLimit();
  await withFetch(async () => freeJson('你好'), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'auto', target: 'zh', transport: 'ai' }, { ip: '198.51.100.45' }),
      env: {},
    });
    const data = await res.json();
    assert.equal(data.provider, 'google-free');
    assert.equal(data.viaFallback, false);
  });
});

test('Workers AI 超时或空结果时回到 provider_busy，不返回空译文', async () => {
  resetRateLimit();
  const env = { AI: { run: async () => ({ translated_text: '   ' }) } };
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'hello', source: 'en', target: 'zh' }, { ip: '198.51.100.46' }),
      env,
    });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'provider_busy');
  });
});

test('Workers AI 多块并发翻译，且译文顺序与原段落一致', async () => {
  resetRateLimit();
  let active = 0;
  let peak = 0;
  const seen = [];
  const env = {
    AI: {
      run: async (_model, args) => {
        active += 1;
        peak = Math.max(peak, active);
        seen.push(args.text.slice(0, 12));
        await new Promise((r) => setTimeout(r, 60));
        active -= 1;
        return { translated_text: args.text.replace(/[^\n]/g, '译') };
      },
    },
  };
  const long = `${'Block one sentence. '.repeat(70)}\n\n${'Block two sentence. '.repeat(70)}`;
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: long, source: 'en', target: 'zh' }, { ip: '198.51.100.47' }),
      env,
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.ok(peak > 1, '多块应并发执行');
    assert.ok(peak <= 3, '并发不超过 3');
    assert.ok(data.translation.indexOf('译'.repeat(5)) === 0, '首块译文应排在最前');
  });
});

test('Workers AI 单块失败会重试一次，不因偶发抖动整篇失败', async () => {
  resetRateLimit();
  let failures = 0;
  const env = {
    AI: {
      run: async (_model, args) => {
        if (args.text.startsWith('Flaky') && failures === 0) {
          failures += 1;
          throw new Error('inference error');
        }
        return { translated_text: '好' };
      },
    },
  };
  await withFetch(async () => new Response('quota', { status: 429 }), async () => {
    const res = await onRequestPost({
      request: postRequest({ text: 'Flaky sentence here.', source: 'en', target: 'zh' }, { ip: '198.51.100.48' }),
      env,
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.translation, '好');
  });
  assert.equal(failures, 1);
});

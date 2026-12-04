/**
 * 临时探针：从 Cloudflare 出口测试各家免密钥翻译通道的真实可用性。
 * 上线排查完即删除，不对外暴露。
 */
const TOKEN = 'tw-probe-20261204';

async function timed(name, fn) {
  const started = Date.now();
  try {
    const r = await fn();
    return { name, ms: Date.now() - started, ...r };
  } catch (e) {
    return { name, ms: Date.now() - started, error: String(e && e.message || e).slice(0, 120) };
  }
}

const trim = (s) => String(s || '').replace(/\s+/g, ' ').slice(0, 60);

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  if (url.searchParams.get('token') !== TOKEN) {
    return new Response('forbidden', { status: 403 });
  }

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
  };

  const jobs = [
    timed('gtx-googleapis', async () => {
      const u = new URL('https://translate.googleapis.com/translate_a/single');
      u.searchParams.set('client', 'gtx');
      u.searchParams.set('sl', 'en');
      u.searchParams.set('tl', 'zh-CN');
      u.searchParams.set('dt', 't');
      u.searchParams.set('dj', '1');
      const body = new URLSearchParams({ q: 'Hello world' });
      const r = await fetch(u.toString(), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: body.toString(),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),

    timed('gtx-clients5', async () => {
      const u = new URL('https://clients5.google.com/translate_a/t');
      u.searchParams.set('client', 'dict-chrome-ex');
      u.searchParams.set('sl', 'en');
      u.searchParams.set('tl', 'zh-CN');
      u.searchParams.set('q', 'Hello world');
      const r = await fetch(u.toString(), { headers });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),

    timed('mymemory', async () => {
      const u = `https://api.mymemory.translated.net/get?q=Hello%20world&langpair=en%7Czh-CN`;
      const r = await fetch(u, { headers });
      const j = await r.json().catch(() => null);
      return { status: r.status, text: trim(j && j.responseData && j.responseData.translatedText) };
    }),

    timed('simplytranslate-google', async () => {
      const u = 'https://simplytranslate.org/api/translate/?engine=google&from=en&to=zh-CN&text=Hello%20world';
      const r = await fetch(u, { headers });
      const j = await r.json().catch(() => null);
      return { status: r.status, text: trim(j && j.translated_text) };
    }),

    timed('libretranslate-terraprint', async () => {
      const r = await fetch('https://translate.terraprint.co/translate', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: 'Hello world', source: 'en', target: 'zh', format: 'text' }),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),

    timed('libretranslate-com', async () => {
      const r = await fetch('https://libretranslate.com/translate', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: 'Hello world', source: 'en', target: 'zh', format: 'text' }),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),

    timed('lingva-ml', async () => {
      const r = await fetch('https://lingva.ml/api/v1/en/zh/Hello%20world', { headers });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),


    timed('gtx-google-com', async () => {
      const u = new URL('https://translate.google.com/translate_a/single');
      u.searchParams.set('client', 'gtx');
      u.searchParams.set('sl', 'en');
      u.searchParams.set('tl', 'zh-CN');
      u.searchParams.set('dt', 't');
      u.searchParams.set('dj', '1');
      const r = await fetch(u.toString(), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: new URLSearchParams({ q: 'Hello world' }).toString(),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),

    timed('gtx-googleapis-cn', async () => {
      const u = new URL('https://translate.googleapis.cn/translate_a/single');
      u.searchParams.set('client', 'gtx');
      u.searchParams.set('sl', 'en');
      u.searchParams.set('tl', 'zh-CN');
      u.searchParams.set('dt', 't');
      u.searchParams.set('dj', '1');
      const body = new URLSearchParams({ q: 'Hello world' });
      const r = await fetch(u.toString(), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: body.toString(),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),

    ...[
      'https://translate.disroot.org/translate',
      'https://lt.vern.cc/translate',
      'https://translate.api.skitzen.com/translate',
      'https://libretranslate.eownerdead.dedyn.io/translate',
      'https://translate.fedilab.app/translate',
    ].map((endpoint) => timed(`lt ${new URL(endpoint).host}`, async () => {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: 'Hello world', source: 'en', target: 'zh', format: 'text' }),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    })),

    timed('bing-edge', async () => {
      const a = await fetch('https://edge.microsoft.com/translate/auth', { headers });
      const token = await a.text();
      if (!a.ok) return { status: a.status, text: 'auth failed' };
      const r = await fetch('https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&to=zh-Hans', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Authorization: `Bearer ${token.trim()}` },
        body: JSON.stringify([{ Text: 'Hello world' }]),
      });
      const t = await r.text();
      return { status: r.status, text: trim(t) };
    }),
  ];

  const results = await Promise.all(jobs);
  return new Response(JSON.stringify({ at: new Date().toISOString(), results }, null, 1), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

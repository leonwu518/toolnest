/**
 * POST /api/translate —— 服务端翻译代理（Cloudflare Pages Function）
 * GET  /api/translate —— 服务状态（是否已配置、支持语言、字符上限）
 *
 * 安全约束：
 * 1. 供应商密钥只从环境变量读取，绝不出现在响应、前端代码或错误信息里。
 * 2. 未配置任何供应商时返回 503，前端显示「服务暂不可用」，不生成任何伪造译文。
 * 3. 单次字符上限、按 IP 限流、12 秒超时、固定错误码。
 */
import { LANGUAGES, getLanguage, providerCode, languagesFor } from '../_lib/languages.js';
import { resolveProvider, callProvider, ProviderError, hasWorkersAI, callWorkersAI } from '../_lib/providers.js';
import { checkRateLimit, refundRateLimit } from '../_lib/rate-limit.js';

const DEFAULT_MAX_CHARS = 5000;
const HARD_MAX_CHARS = 10000;
const MAX_BODY_BYTES = 96 * 1024;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function maxChars(env) {
  const n = Number(env.TRANSLATE_MAX_CHARS) || DEFAULT_MAX_CHARS;
  return Math.min(HARD_MAX_CHARS, Math.max(100, n));
}

function rateConfig(env) {
  return {
    requests: Math.max(1, Number(env.TRANSLATE_RATE_LIMIT) || 60),
    windowSeconds: Math.max(60, Number(env.TRANSLATE_RATE_WINDOW) || 600),
  };
}

function clientIp(request) {
  return request.headers.get('CF-Connecting-IP')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'unknown';
}

function publicLanguages(provider) {
  const list = provider ? languagesFor(provider.id) : LANGUAGES;
  return list.map((l) => ({ code: l.code, en: l.en, zh: l.zh }));
}

export function statusPayload(env) {
  const provider = resolveProvider(env);
  const lim = rateConfig(env);
  return {
    ok: true,
    configured: Boolean(provider),
    provider: provider ? provider.id : null,
    providerLabel: provider ? provider.label : null,
    providerTier: provider ? (provider.free ? 'free' : 'official') : null,
    free: Boolean(provider && provider.free),
    /* 是否绑定了 Workers AI 兜底通道（绑定后即使免费通道被限流也能翻译） */
    aiFallback: hasWorkersAI(env),
    maxChars: maxChars(env),
    rateLimit: { requests: lim.requests, windowSeconds: lim.windowSeconds },
    languages: publicLanguages(provider),
  };
}

export async function onRequestGet({ env }) {
  return json(statusPayload(env));
}

export async function onRequestPost({ request, env }) {
  const provider = resolveProvider(env);
  if (!provider) {
    return json({
      ok: false,
      error: 'not_configured',
      message: 'Translation service is not configured on this server.',
    }, 503);
  }

  const ip = clientIp(request);
  const limit = await checkRateLimit(ip, env);
  if (!limit.ok) {
    return json({ ok: false, error: 'rate_limited', retryAfter: limit.retryAfter }, 429);
  }

  if (!/application\/json/i.test(request.headers.get('content-type') || '')) {
    return json({ ok: false, error: 'invalid_request' }, 415);
  }
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY_BYTES) return json({ ok: false, error: 'too_long' }, 413);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'invalid_request' }, 400);
  }

  const text = typeof body?.text === 'string' ? body.text : '';
  const sourceRaw = typeof body?.source === 'string' ? body.source : 'auto';
  const targetRaw = typeof body?.target === 'string' ? body.target : '';
  /* 浏览器端本地检测的源语言，只作为兜底通道（Workers AI）的提示 */
  const hintRaw = typeof body?.hint === 'string' ? body.hint : '';

  if (!text.trim()) return json({ ok: false, error: 'invalid_request' }, 400);
  if (text.length > MAX_BODY_BYTES) return json({ ok: false, error: 'too_long' }, 413);

  const chars = Array.from(text).length;
  const cap = maxChars(env);
  if (chars > cap) return json({ ok: false, error: 'too_long', maxChars: cap, chars }, 413);

  const target = getLanguage(targetRaw);
  if (!target) return json({ ok: false, error: 'unsupported_language', field: 'target' }, 400);

  const source = sourceRaw === 'auto' ? 'auto' : (getLanguage(sourceRaw)?.code || '');
  if (!source) return json({ ok: false, error: 'unsupported_language', field: 'source' }, 400);
  if (source !== 'auto' && source === target.code) return json({ ok: false, error: 'same_language' }, 400);

  if (!providerCode(target, provider.id, 'target')) {
    return json({ ok: false, error: 'unsupported_language', field: 'target' }, 400);
  }
  if (source !== 'auto' && !providerCode(getLanguage(source), provider.id, 'source')) {
    return json({ ok: false, error: 'unsupported_language', field: 'source' }, 400);
  }

  /* 诊断入口：transport=ai 时强制走本机模型，用来确认兜底链路真的接上了 */
  const forceAi = body?.transport === 'ai' && provider.free && hasWorkersAI(env);

  const controller = new AbortController();
  const timeoutMs = Math.min(25000, Math.max(2000, Number(env.TRANSLATE_TIMEOUT_MS) || 12000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let result;
    if (forceAi) {
      result = await callWorkersAI(env, {
        text,
        source: source === 'auto' ? (hintRaw ? getLanguage(hintRaw)?.code || '' : '') : source,
        target: target.code,
        model: typeof body?.model === 'string' ? body.model : undefined,
      });
      result.providerId = 'workers-ai';
      result.providerLabel = 'Workers AI';
    } else {
      try {
        result = await callProvider(provider, {
          text,
          source: source === 'auto' ? '' : source,
          target: target.code,
          signal: controller.signal,
        });
      } catch (err) {
        // 免费通道被机房出口限流时，若绑定了 Workers AI，就换本机模型兜底
        const hintCode = hintRaw ? (getLanguage(hintRaw)?.code || '') : '';
        const canUseAI = provider.free && hasWorkersAI(env)
          && err instanceof ProviderError
          && (err.code === 'provider_busy' || err.code === 'provider_error')
          && (source !== 'auto' || hintCode);
        if (!canUseAI) throw err;
        result = await callWorkersAI(env, {
          text,
          source: source === 'auto' ? hintCode : source,
          target: target.code,
        });
        result.providerId = 'workers-ai';
        result.providerLabel = 'Workers AI';
      }
    }

    // 自动检测出的源语言与目标相同时，供应商通常原样返回。宁可明确报错，
    // 也不要让用户以为「翻译完成」却拿到一段和原文一模一样的内容。
    const detectedCode = result.detectedSource || '';
    if (source === 'auto' && detectedCode === target.code && result.translation.trim() === text.trim()) {
      return json({ ok: false, error: 'same_language', detectedSource: detectedCode }, 400);
    }

    return json({
      ok: true,
      translation: result.translation,
      detectedSource: result.detectedSource || '',
      source,
      target: target.code,
      provider: result.providerId || provider.id,
      providerLabel: result.providerLabel || provider.label,
      chars,
      viaFallback: result.providerId === 'workers-ai',
    });
  } catch (err) {
    await refundRateLimit(ip, env);
    if (err?.name === 'AbortError') return json({ ok: false, error: 'timeout' }, 504);
    if (err instanceof ProviderError) {
      if (err.code === 'provider_busy') return json({ ok: false, error: 'provider_busy' }, 503);
      if (err.code === 'rate_limited') return json({ ok: false, error: 'rate_limited', retryAfter: 15 }, 429);
      if (err.code === 'unsupported_language') return json({ ok: false, error: 'unsupported_language' }, 400);
      console.error('[translate] provider error', provider.id, err.code, String(err.detail || '').slice(0, 200));
      return json({ ok: false, error: 'provider_error' }, 502);
    }
    console.error('[translate] unexpected error', String(err?.message || err).slice(0, 200));
    return json({ ok: false, error: 'provider_error' }, 502);
  } finally {
    clearTimeout(timer);
  }
}

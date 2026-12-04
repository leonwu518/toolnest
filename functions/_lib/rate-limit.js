/**
 * 极简限流：按 IP 的滑动窗口。
 *
 * 默认用实例内存（免费、零配置，但冷启动会重置，属于尽力而为）。
 * 绑定 KV（变量名 TRANSLATE_KV）后改为跨实例共享，适合正式流量。
 */
const buckets = new Map();

/** 仅供测试重置 */
export function resetRateLimit() {
  buckets.clear();
}

function prune(now, windowMs) {
  for (const [key, list] of buckets) {
    const kept = list.filter((t) => now - t < windowMs);
    if (kept.length) buckets.set(key, kept);
    else buckets.delete(key);
  }
}

/**
 * @returns {Promise<{ok: boolean, retryAfter: number, remaining: number}>}
 */
export async function checkRateLimit(ip, env = {}, now = Date.now()) {
  const limit = Math.max(1, Number(env.TRANSLATE_RATE_LIMIT) || 60);
  const windowSeconds = Math.max(60, Number(env.TRANSLATE_RATE_WINDOW) || 600);
  const windowMs = windowSeconds * 1000;
  const key = `rl:${ip || 'unknown'}`;

  if (env.TRANSLATE_KV && typeof env.TRANSLATE_KV.get === 'function') {
    let list = [];
    try {
      list = (await env.TRANSLATE_KV.get(key, 'json')) || [];
    } catch {
      list = [];
    }
    const recent = list.filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      return { ok: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000), remaining: 0 };
    }
    recent.push(now);
    try {
      await env.TRANSLATE_KV.put(key, JSON.stringify(recent), { expirationTtl: windowSeconds + 60 });
    } catch {
      /* KV 写入失败不影响本次请求 */
    }
    return { ok: true, retryAfter: 0, remaining: limit - recent.length };
  }

  if (buckets.size > 5000) prune(now, windowMs);
  const list = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - list[0])) / 1000), remaining: 0 };
  }
  list.push(now);
  buckets.set(key, list);
  return { ok: true, retryAfter: 0, remaining: limit - list.length };
}

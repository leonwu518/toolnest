import { role, on, msg, fmt, toast, copyText } from '../utils.js';
import {
  countChars, detectLanguage, normalizeDetected,
  HISTORY_KEY, sanitizeHistory, pushHistory,
} from './translator-core.js';

export default function init() {
  const root = role('translator');
  if (!root) return;

  const input = role('input', root);
  const output = role('output', root);
  const sourceSel = role('source-lang', root);
  const targetSel = role('target-lang', root);
  const countEl = role('count', root);
  const detectedEl = role('detected', root);
  const metaEl = role('meta', root);
  const copyBtn = role('copy', root);
  const clearBtn = role('clear', root);
  const swapBtn = role('swap', root);
  const goBtn = role('translate', root);
  const goLabel = role('translate-label', root);
  const errorBox = role('error', root);
  const notice = role('notice', root);
  const noticeTitle = role('notice-title', root);
  const noticeBody = role('notice-body', root);
  const historyWrap = role('history-wrap', root);
  const historyList = role('history', root);
  const clearHistoryBtn = role('clear-history', root);
  const langChips = role('lang-chips', root);
  const fallbackNote = role('fallback-note', root);
  const serviceNote = role('service-note', root);

  if (!input || !output || !sourceSel || !targetSel) return;

  const locale = document.documentElement.dataset.lang === 'zh' ? 'zh-CN' : 'en-US';
  const placeholderText = msg('resultPlaceholder');
  const state = {
    configured: false,
    maxChars: Number(root.dataset.maxChars) || 5000,
    providerLabel: '',
    busy: false,
    output: '',
    detected: '',
    targetTouched: false,
    history: loadHistory(),
  };

  /* ---------- 工具函数 ---------- */
  const nf = (n) => Number(n).toLocaleString(locale);
  const nameOf = (code) => {
    if (!code) return '';
    for (const sel of [sourceSel, targetSel]) {
      const opt = Array.from(sel.options).find((o) => o.value === code);
      if (opt) return opt.textContent.trim();
    }
    return code;
  };
  const hasOption = (code) => Array.from(targetSel.options).some((o) => o.value === code);

  function setError(text) {
    errorBox.textContent = text || '';
    errorBox.hidden = !text;
  }
  function clearError() {
    setError('');
  }

  function showPlaceholder() {
    output.textContent = '';
    const span = document.createElement('span');
    span.className = 'tr-placeholder';
    span.textContent = placeholderText;
    output.appendChild(span);
    output.classList.remove('is-error');
  }

  function resetResult() {
    state.output = '';
    showPlaceholder();
    copyBtn.disabled = true;
    metaEl.textContent = '';
  }

  function updateCount() {
    const n = countChars(input.value);
    countEl.textContent = `${nf(n)} / ${nf(state.maxChars)}`;
    countEl.classList.toggle('is-over', n > state.maxChars);
    return n;
  }

  function updateDetected() {
    if (sourceSel.value !== 'auto') {
      state.detected = '';
      detectedEl.textContent = '';
      return;
    }
    const code = detectLanguage(input.value);
    state.detected = code;
    detectedEl.textContent = code ? fmt('detectedLabel', { lang: nameOf(code) }) : '';
  }

  /* ---------- 服务状态 ---------- */
  function showNotice() {
    notice.hidden = false;
    noticeTitle.textContent = msg('unavailableTitle');
    noticeBody.textContent = msg('unavailableBody');
  }
  function hideNotice() {
    notice.hidden = true;
  }

  function applyStatus(data) {
    state.configured = Boolean(data && data.configured);
    if (data && Number(data.maxChars) > 0) state.maxChars = Number(data.maxChars);
    state.providerLabel = (data && data.providerLabel) || '';

    if (serviceNote) {
      const free = Boolean(data && data.free);
      serviceNote.hidden = !free;
      serviceNote.textContent = free ? msg('freeNote') : '';
    }

    if (data && Array.isArray(data.languages) && data.languages.length) {
      const allowed = new Set(data.languages.map((l) => l.code));
      for (const sel of [sourceSel, targetSel]) {
        for (const opt of Array.from(sel.options)) {
          if (opt.value !== 'auto' && !allowed.has(opt.value)) opt.remove();
        }
      }
      if (langChips) {
        langChips.textContent = '';
        for (const l of data.languages) {
          const chip = document.createElement('span');
          chip.className = 'tr-lang-chip';
          chip.textContent = locale === 'zh-CN' ? l.zh : l.en;
          langChips.appendChild(chip);
        }
      }
    }

    if (!hasOption(targetSel.value)) targetSel.selectedIndex = 0;

    updateCount();
    if (state.configured) hideNotice();
    else showNotice();
    goBtn.disabled = !state.configured || state.busy;
    goBtn.title = state.configured ? '' : msg('unavailableTitle');
  }

  async function loadStatus() {
    try {
      const res = await fetch('/api/translate', {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(String(res.status));
      applyStatus(await res.json());
    } catch {
      /* 静态预览环境没有 Pages Function，同样按「未配置」处理 */
      applyStatus({ configured: false });
    }
  }

  /* ---------- 翻译 ---------- */
  function setBusy(busy) {
    state.busy = busy;
    root.classList.toggle('is-busy', busy);
    goBtn.disabled = busy || !state.configured;
    if (goLabel) goLabel.textContent = busy ? msg('translating') : msg('translate');
    if (input) input.readOnly = false;
  }

  function serverError(status, data) {
    const code = data && data.error ? data.error : '';
    if (code === 'provider_busy') return msg('errorBusy');
    if (status === 503 || code === 'not_configured') {
      showNotice();
      return msg('errorUnavailable');
    }
    if (status === 429 || code === 'rate_limited') {
      const wait = data && data.retryAfter ? fmt('retryAfter', { n: data.retryAfter }) : '';
      return [msg('errorRateLimited'), wait].filter(Boolean).join(locale === 'zh-CN' ? '' : ' ');
    }
    if (status === 413 || code === 'too_long') {
      return fmt('errorTooLong', { max: nf(state.maxChars) });
    }
    if (code === 'same_language') return msg('errorSame');
    if (code === 'unsupported_language') return msg('errorUnsupported');
    if (status === 504 || code === 'timeout') return msg('errorTimeout');
    return msg('errorProvider');
  }

  /* 目标语言默认取「另一个语种」。若用户没动过下拉框，而输入文本恰好就是
   * 目标语言（例如在英文页粘贴中文），自动切到对向，避免出现「译文＝原文」。 */
  function alignTarget(text) {
    if (sourceSel.value !== 'auto' || state.targetTouched) return;
    const current = targetSel.value;
    if (current !== 'en' && current !== 'zh') return;
    if (detectLanguage(text) !== current) return;
    const other = current === 'en' ? 'zh' : 'en';
    if (hasOption(other)) targetSel.value = other;
  }

  async function translate(attempt = 0) {
    // 点击事件会作为第一个参数传进来，这里兜底成数字
    if (typeof attempt !== 'number') attempt = 0;
    clearError();
    if (fallbackNote) fallbackNote.hidden = true;
    if (!state.configured) { showNotice(); return; }
    if (state.busy) return;

    const text = input.value;
    if (!text.trim()) {
      setError(msg('errorEmpty'));
      input.focus();
      return;
    }
    const chars = countChars(text);
    if (chars > state.maxChars) {
      setError(fmt('errorTooLong', { max: nf(state.maxChars) }));
      return;
    }

    alignTarget(text);

    const source = sourceSel.value;
    const target = targetSel.value;
    if (source !== 'auto' && source === target) {
      setError(msg('errorSame'));
      return;
    }

    setBusy(true);
    metaEl.textContent = msg('translating');
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, source, target, hint: detectLanguage(text) || '' }),
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }

      if (!res.ok || !data || data.ok !== true) {
        const code = data && data.error;
        // 引擎抖动：静默重试两次（1.2s / 2.4s），别让用户第一次点就看到红字
        if (code === 'provider_busy' && attempt < 2) {
          metaEl.textContent = msg('retrying');
          setBusy(false);
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          return translate(attempt + 1);
        }
        setError(serverError(res.status, data));
        metaEl.textContent = '';
        return;
      }

      const translation = String(data.translation || '');
      if (!translation) {
        setError(msg('errorProvider'));
        metaEl.textContent = '';
        return;
      }

      state.output = translation;
      output.textContent = translation;
      output.dir = 'auto';
      output.classList.remove('is-error');
      copyBtn.disabled = false;
      if (fallbackNote) fallbackNote.hidden = data.viaFallback !== true;
      metaEl.textContent = fmt('resultMeta', {
        provider: data.providerLabel || state.providerLabel || String(data.provider || ''),
        n: nf(data.chars || chars),
      });

      let detected = '';
      if (source === 'auto' && data.detectedSource) {
        detected = normalizeDetected(data.detectedSource, Array.from(sourceSel.options).map((o) => o.value));
        if (detected) {
          state.detected = detected;
          detectedEl.textContent = fmt('detectedLabel', { lang: nameOf(detected) });
        }
      }

      addHistory({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: Date.now(),
        from: source === 'auto' ? (detected || state.detected || 'auto') : source,
        to: target,
        provider: data.provider || '',
        text,
        out: translation,
      });
    } catch {
      setError(msg('errorNetwork'));
      metaEl.textContent = '';
    } finally {
      setBusy(false);
    }
  }

  /* ---------- 历史记录 ---------- */
  function loadHistory() {
    try {
      return sanitizeHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'));
    } catch {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
    } catch {
      /* 隐私模式或配额不足时静默降级，不影响翻译 */
    }
  }

  function formatTime(ts) {
    try {
      return new Date(ts).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function renderHistory() {
    historyList.textContent = '';
    for (const item of state.history) {
      const li = document.createElement('li');
      const wrap = document.createElement('div');
      wrap.className = 'tr-history-item';

      const load = document.createElement('button');
      load.type = 'button';
      load.className = 'tr-history-load';
      load.dataset.id = item.id;

      const meta = document.createElement('span');
      meta.className = 'tr-history-meta';
      const pair = document.createElement('span');
      pair.className = 'pair';
      pair.textContent = `${nameOf(item.from) || msg('autoShort')} → ${nameOf(item.to)}`;
      const time = document.createElement('span');
      time.textContent = formatTime(item.at);
      meta.append(pair, time);

      const preview = document.createElement('span');
      preview.className = 'tr-history-text';
      preview.textContent = item.text.replace(/\s+/g, ' ').slice(0, 120);

      load.append(meta, preview);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'tr-history-del';
      del.dataset.del = item.id;
      del.setAttribute('aria-label', msg('deleteEntry'));
      del.title = msg('deleteEntry');
      del.textContent = '×';

      wrap.append(load, del);
      li.append(wrap);
      historyList.append(li);
    }
    historyWrap.hidden = state.history.length === 0;
  }

  function addHistory(item) {
    state.history = pushHistory(state.history, item);
    saveHistory();
    renderHistory();
  }

  function restoreHistory(id) {
    const item = state.history.find((h) => h.id === id);
    if (!item) return;
    input.value = item.text;
    if (hasOption(item.from)) sourceSel.value = item.from;
    else sourceSel.value = 'auto';
    if (hasOption(item.to)) targetSel.value = item.to;
    state.targetTouched = true;
    state.output = item.out;
    output.textContent = item.out;
    output.dir = 'auto';
    output.classList.remove('is-error');
    copyBtn.disabled = false;
    metaEl.textContent = item.provider ? fmt('resultMeta', { provider: state.providerLabel || item.provider, n: nf(countChars(item.text)) }) : '';
    updateCount();
    updateDetected();
    clearError();
    input.focus();
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ---------- 交互 ---------- */
  on(input, 'input', () => {
    updateCount();
    updateDetected();
  });

  on(input, 'keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      translate();
    }
  });

  on(sourceSel, 'change', () => {
    updateDetected();
    clearError();
  });
  on(targetSel, 'change', () => {
    state.targetTouched = true;
    clearError();
  });

  on(goBtn, 'click', () => translate());

  on(clearBtn, 'click', () => {
    input.value = '';
    resetResult();
    updateCount();
    updateDetected();
    clearError();
    input.focus();
  });

  on(copyBtn, 'click', () => {
    if (state.output) copyText(state.output);
  });

  on(swapBtn, 'click', () => {
    const from = sourceSel.value;
    const to = targetSel.value;
    let other = from === 'auto' ? state.detected : from;
    if (!other || !hasOption(other) || other === to) other = to === 'zh' ? 'en' : 'zh';
    if (!hasOption(other)) return;

    if (state.output) {
      input.value = state.output;
      resetResult();
      updateCount();
    }
    sourceSel.value = to;
    targetSel.value = other;
    state.targetTouched = true;
    updateDetected();
    clearError();
    input.focus();
  });

  on(historyList, 'click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      state.history = state.history.filter((h) => h.id !== del.dataset.del);
      saveHistory();
      renderHistory();
      return;
    }
    const load = e.target.closest('[data-id]');
    if (load) restoreHistory(load.dataset.id);
  });

  on(clearHistoryBtn, 'click', () => {
    if (!state.history.length) return;
    state.history = [];
    saveHistory();
    renderHistory();
    toast(msg('historyCleared'), 'success');
  });

  /* ---------- 启动 ---------- */
  showPlaceholder();
  updateCount();
  updateDetected();
  renderHistory();
  loadStatus();
}

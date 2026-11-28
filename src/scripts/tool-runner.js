/* 按需加载当前工具的逻辑脚本：每个工具一个独立 chunk，页面不会加载无关代码
 * 同时安装统一反馈边界与工具四态状态机。 */
import { msg, showError } from './utils.js';
import { feedback, setToolState, clearFeedback, installErrorBoundary, installDebugPanel } from './feedback.js';

installErrorBoundary();
installDebugPanel();

/* 显式完成信号：任何工具调用 downloadBlob() 生成文件时由 utils 派发该事件。
 * 比"猜测状态文字"可靠——合并/转 PDF 这类工具的提示文案各不相同。 */
let completeRun = null;
document.addEventListener('toolwild:downloaded', () => { if (completeRun) completeRun(); });

/* 状态机：点击「开始处理」后进入 processing，检测结果区/错误区后进入 success | error
 * 纯计算类工具（无文件输入、无下载产物）是同步完成的，不进入该状态机：
 * 否则遮罩会在 900ms 后盖住结果，且因数值未变化无法判定完成，最终误报「处理失败」。 */
document.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('[data-role="run"]');
  if (!btn) return;
  const body = btn.closest('[data-role="tool-state"]');
  if (!body) return;
  clearFeedback('inline');
  clearFeedback('banner');
  const heavy = body.querySelector('input[type="file"]') || body.querySelector('[data-role="download"]');
  if (!heavy) {
    /* 同步工具：清掉可能残留的遮罩与禁用态，把结果区留给工具自己更新 */
    setToolState('idle', btn);
    return;
  }
  setToolState('processing', btn);
  const output = body.querySelector('[data-role="output"], [data-role="preview"], [data-role="result"]');
  const before = output ? String(output.value ?? output.textContent ?? '') : null;
  const download = body.querySelector('[data-role="download"]');
  const started = Date.now();
  let finished = false;
  let timer = null;
  const finish = (state, message) => {
    if (finished) return;
    finished = true;
    if (timer) clearInterval(timer);
    if (completeRun === onDownloaded) completeRun = null;
    setToolState(state, btn);
    if (message) feedback(message, { type: 'banner' });
  };
  const onDownloaded = () => finish('success', 'localDone');
  const check = () => {
    if (finished) return true;
    const err = body.querySelector('[data-role="error"]:not([hidden])');
    const status = body.querySelector('[data-role="status"]')?.textContent || '';
    const done = download && !download.disabled;
    const changed = output && before !== null && String(output.value ?? output.textContent ?? '') !== before;
    if (err) { finish('error'); return true; }
    if (done || changed || /完成|已生成|已保存|已转换|已合并|已拆分|done|success|generated|saved|complete/i.test(status)) {
      finish('success', 'localDone');
      return true;
    }
    /* 大文件 PDF / 表格处理可能超过 20 秒，给到 90 秒再判失败 */
    if (Date.now() - started > 90000) { finish('error', 'PROCESS_FAILED'); return true; }
    return false;
  };
  completeRun = onDownloaded;
  /* 同步工具在下一帧即可判定完成，避免禁用控件影响连续操作 */
  setTimeout(check, 0);
  timer = setInterval(check, 250);
}, true);

/* ---------- 工具串联：sessionStorage 仅传文本/配置，大文件提示重选 ---------- */
const CHAINS = {
  'image-compressor': ['image-resizer', 'image-converter', 'image-to-pdf'],
  'excel-to-csv': ['csv-cleaner', 'batch-text-processor'],
  'image-to-pdf': ['merge-pdf', 'split-pdf'],
};
const HANDOFF_KEY = 'toolwild.handoff';
const handoffLang = document.documentElement.dataset.lang || 'zh';

function readHandoff() {
  try { return JSON.parse(sessionStorage.getItem(HANDOFF_KEY) || 'null'); } catch { return null; }
}
function storeHandoff(to) {
  const out = document.querySelector('[data-role="output"], [data-role="result"]');
  const text = out ? String(out.value ?? out.textContent ?? '').trim() : '';
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
      from: document.documentElement.dataset.tool || '', to,
      text: text.slice(0, 200000), needsFile: !text, at: Date.now(),
    }));
  } catch { /* 隐私模式下忽略 */ }
}
function renderNextTools() {
  const host = document.querySelector('[data-role="next-tools"]');
  const row = host?.querySelector('[data-role="next-tools-row"]');
  const slug = document.documentElement.dataset.tool;
  if (!host || !row || !slug || !CHAINS[slug]) return;
  let index = [];
  try { index = JSON.parse(document.getElementById('tool-index')?.textContent || '[]'); } catch { index = []; }
  const bySlug = Object.fromEntries(index.map((t) => [t.s, t]));
  CHAINS[slug].forEach((s) => {
    const a = document.createElement('a');
    a.className = 'chip';
    a.href = `${handoffLang === 'en' ? '/en' : ''}/tools/${s}/`;
    const t = bySlug[s];
    a.textContent = t ? (handoffLang === 'zh' ? t.zh.n : t.en.n) : s;
    a.addEventListener('click', () => storeHandoff(s));
    row.appendChild(a);
  });
  host.hidden = false;
}
function restoreHandoff() {
  const h = readHandoff();
  if (!h || h.to !== document.documentElement.dataset.tool) return;
  try { sessionStorage.removeItem(HANDOFF_KEY); } catch { /* ignore */ }
  if (h.text) {
    const input = document.querySelector('[data-role="input"]');
    if (input) {
      input.value = h.text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      feedback('nextLoaded', { type: 'banner' });
    }
  } else {
    feedback('nextNeedFile', { type: 'banner' });
  }
}

const loaders = import.meta.glob('./tools/*.js');

export function runTool() {
  const slug = document.documentElement.dataset.tool;
  if (!slug) return;
  const loader = loaders[`./tools/${slug}.js`];
  if (!loader) {
    showError(msg('readError'));
    return;
  }
  loader()
    .then((mod) => {
      try {
        if (typeof mod.default === 'function') mod.default();
        renderNextTools();
        restoreHandoff();
      }
      catch (err) { console.warn('[ToolWild] tool init failed', err); showError('PROCESS_FAILED'); }
    })
    .catch((err) => {
      console.warn('[ToolWild] tool load failed', err);
      showError('PROCESS_FAILED');
    });
}

runTool();

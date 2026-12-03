/* 田字格字帖生成器 —— 全程浏览器本地处理，不上传任何输入。
 *
 * 打印与预览一致性策略：
 *   纸张与格子都在 DOM 里（#hw-sheet），屏幕与打印共用同一套元素。
 *   固定版式 A4 / 25mm 边距 / 16mm 格 / 10 列 × 15 行（见 handwriting-core.js）。
 *   分页由纯逻辑层计算，不交给浏览器自动分页，避免 page-break 漂移。
 */
import { role, roles, on, msg, debounce } from '../utils.js';
import { trackToolUse } from '../analytics.js';
import {
  LAYOUT, toChars, compose, isTraced, paginate, summary,
} from './handwriting-core.js';

const TRACE_COLORS = { demo: '#1e293b', trace: '#b8b8b8', blank: '#b8b8b8' };
const DEFAULTS = {
  mode: 'free', compose: 'char',
  grid: 'tian', trace: 'demo', pinyin: false, text: '',
};

export default function init() {
  const sheet = role('paper-sheet');
  const pagesHost = role('pages');
  const emptyEl = role('empty');
  const statsEl = role('stats');
  const inputEl = role('input');
  if (!sheet || !pagesHost) return;

  // 预设数据由组件以内联 JSON 注入
  let presets = [];
  const presetEl = document.querySelector('[data-hw-presets]');
  if (presetEl) {
    try { presets = JSON.parse(presetEl.textContent || '[]'); } catch { presets = []; }
  }

  let pinyinMap = null;
  let pinyinLoading = null;
  let fontLoading = null;

  // 字帖字体加载完成后才绘制，避免先闪现系统字体、打印时字体不一致。
  // 空内容时不请求字体；用户一开始输入或点预设，再按需加载 1.2MB 子集。
  function ensureFont() {
    if (!fontLoading) {
      fontLoading = document.fonts?.load('11mm "ToolWild WenKai"').catch(() => {}) || Promise.resolve();
    }
    return fontLoading;
  }

  const checked = (name) => roles(name).find((e) => e.checked)?.value || '';

  function state() {
    return {
      mode: checked('mode') || DEFAULTS.mode,
      compose: checked('compose') || DEFAULTS.compose,
      grid: checked('grid') || DEFAULTS.grid,
      trace: checked('trace') || DEFAULTS.trace,
      pinyin: checked('pinyin') === 'on',
      text: inputEl?.value || '',
    };
  }

  async function ensurePinyin() {
    if (pinyinMap) return pinyinMap;
    if (!pinyinLoading) {
      pinyinLoading = import('../../data/handwriting/pinyin.js')
        .then((m) => {
          const map = new Map();
          for (const pair of m.PINYIN_DATA.split(';')) {
            const i = pair.indexOf(':');
            if (i > 0) map.set(pair.slice(0, i), pair.slice(i + 1));
          }
          pinyinMap = map;
          return map;
        });
    }
    return pinyinLoading;
  }

  function makeCell(ch, s, traced, py) {
    const cell = document.createElement('div');
    cell.className = 'hw-cell';
    cell.dataset.grid = s.grid;

    const glyph = document.createElement('span');
    glyph.className = 'hw-glyph';
    glyph.textContent = ch || '';
    if (traced && ch) {
      glyph.dataset.trace = 'true';
      glyph.style.setProperty('--trace-color', TRACE_COLORS[s.trace] || TRACE_COLORS.trace);
    }
    cell.appendChild(glyph);

    if (s.pinyin && py) {
      const p = document.createElement('span');
      p.className = 'hw-pinyin';
      p.textContent = py;
      cell.appendChild(p);
    }
    return cell;
  }

  async function render() {
    const s = state();
    const chars = toChars(s.text, s.mode);
    const sequence = compose(chars, s.compose);
    const pages = paginate(sequence, s.mode);

    // 固定版式：A4，边距由 LAYOUT 决定，CSS 变量供屏幕与打印共用
    const root = document.documentElement;
    root.style.setProperty('--page-size', 'A4');
    root.style.setProperty('--margin-x-mm', `${LAYOUT.marginX}mm`);
    root.style.setProperty('--margin-y-mm', `${LAYOUT.marginY}mm`);
    sheet.style.setProperty('--paper-w', `${LAYOUT.paperW}mm`);
    sheet.style.setProperty('--paper-h', `${LAYOUT.paperH}mm`);
    sheet.style.setProperty('--cell-size', `${LAYOUT.cellMm}mm`);
    sheet.style.setProperty('--gap', `${LAYOUT.gapMm}mm`);
    sheet.style.setProperty('--per-row', String(LAYOUT.perRow));
    sheet.style.setProperty('--rows-per-page', String(LAYOUT.rowsPerPage));

    let pyMap = null;
    if (s.pinyin) pyMap = await ensurePinyin();
    if (pages.length > 0) await ensureFont();

    pagesHost.textContent = '';
    for (const pageChars of pages) {
      const page = document.createElement('div');
      page.className = 'hw-page';
      // 每页固定 150 格：不足的补空格，保证逐页尺寸一致
      for (let i = 0; i < LAYOUT.perRow * LAYOUT.rowsPerPage; i++) {
        const ch = pageChars[i] || '';
        const traced = isTraced(pageChars, i, s.trace);
        const py = pyMap && ch ? pyMap.get(ch) || '' : '';
        page.appendChild(makeCell(ch, s, traced, py));
      }
      pagesHost.appendChild(page);
    }

    emptyEl.hidden = pages.length > 0;
    if (statsEl) {
      const spec = summary(pages.length);
      statsEl.textContent = `${msg('charCount').replace('{n}', String(chars.length))} · ${msg('pageSpec')
        .replace('{p}', String(spec.pageCount))
        .replace('{g}', String(spec.gridMm))
        .replace('{r}', String(spec.rowsPerPage))}`;
    }
  }

  const update = debounce(() => { render(); }, 80);

  on(inputEl, 'input', update);
  ['mode', 'compose', 'grid', 'trace', 'pinyin'].forEach((name) => {
    roles(name).forEach((el) => {
      on(el, 'input', update);
      on(el, 'change', update);
    });
  });

  // 诗词快捷填充
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    on(btn, 'click', () => {
      const p = presets.find((x) => x.id === btn.dataset.preset);
      if (!p || !inputEl) return;
      // 填充时切换到自由文本 + 原文连续（每字一次，适合古诗）
      roles('mode').forEach((e) => { e.checked = e.value === 'free'; });
      roles('compose').forEach((e) => { e.checked = e.value === 'passage'; });
      inputEl.value = p.text;
      render();
    });
  });

  on(role('print'), 'click', async () => {
    if (!inputEl.value.trim() && state().mode !== 'blank') {
      const err = role('error');
      if (err) { err.textContent = msg('emptyPreview'); err.hidden = false; }
      return;
    }
    // 打印前等待最后一次渲染与字体就绪，避免控制面板刚改完就打印时拿到旧内容/回退字体。
    await render();
    await document.fonts.ready;
    trackToolUse();
    window.print();
  });

  on(role('clear'), 'click', () => {
    if (inputEl) inputEl.value = '';
    const err = role('error');
    if (err) { err.hidden = true; err.textContent = ''; }
    render();
  });

  on(role('reset'), 'click', () => {
    roles('mode').forEach((e) => { e.checked = e.value === DEFAULTS.mode; });
    roles('compose').forEach((e) => { e.checked = e.value === DEFAULTS.compose; });
    roles('grid').forEach((e) => { e.checked = e.value === DEFAULTS.grid; });
    roles('trace').forEach((e) => { e.checked = e.value === DEFAULTS.trace; });
    roles('pinyin').forEach((e) => { e.checked = e.value === 'off'; });
    if (inputEl) inputEl.value = DEFAULTS.text;
    render();
  });

  // 使用指南：滚动到页面底部的「如何使用」区块
  on(role('guide'), 'click', () => {
    const target = document.querySelector('#howto') || document.querySelector('.howto-section')
      || Array.from(document.querySelectorAll('h2')).find((h) => /how to|如何使用/i.test(h.textContent || ''));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  render();
}

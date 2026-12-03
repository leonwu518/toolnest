/* 田字格字帖生成器 —— 全程浏览器本地处理，不上传任何输入。
 *
 * 打印与预览一致性策略：
 *   纸张与格子都在 DOM 里（#hw-sheet），屏幕与打印共用同一套元素。
 *   分页由本文件按「每页行数 × 每行字数」计算，不交给浏览器自动分页，
 *   因此不会出现 page-break 位置漂移导致的空白页。
 *   @page 尺寸与页边距通过 CSS 变量同步给打印样式。
 */
import { role, roles, on, msg, debounce } from '../utils.js';
import { trackToolUse } from '../analytics.js';

/* 纸张尺寸（mm）：宽、高 */
const PAPER = {
  a4: { w: 210, h: 297, label: 'A4' },
  a5: { w: 148, h: 210, label: 'A5' },
  letter: { w: 215.9, h: 279.4, label: 'Letter' },
};

/* 默认设置：恢复默认与首次渲染共用 */
const DEFAULTS = {
  mode: 'free', grid: 'tian', trace: false, traceColor: 'red',
  fontSize: 36, repeat: 2, perRow: 8, paper: 'a4',
  margins: { top: 10, bottom: 10, left: 10, right: 10 },
  pinyin: false, pinyinFour: false,
  text: '',
};

const TRACE_COLORS = { red: '#dc2626', gray: '#9ca3af', blue: '#93c5fd' };

export default function init() {
  const sheet = role('paper-sheet');
  const pagesHost = role('pages');
  const emptyEl = role('empty');
  const statsEl = role('stats');
  const inputEl = role('input');
  if (!sheet || !pagesHost) return;

  let pinyinMap = null;      // 按需加载，未开启拼音时不加载 47KB 表
  let pinyinLoading = null;

  /* ---------- 状态读取 ---------- */
  const checked = (name) => roles(name).find((e) => e.checked)?.value || '';
  const num = (name, fallback, min, max) => {
    const v = Number(role(name)?.value);
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  };

  function state() {
    return {
      mode: checked('mode') || DEFAULTS.mode,
      grid: checked('grid') || DEFAULTS.grid,
      trace: !!role('trace')?.checked,
      traceColor: role('trace-color')?.value || DEFAULTS.traceColor,
      fontSize: num('font-size', DEFAULTS.fontSize, 12, 72),
      repeat: num('repeat', DEFAULTS.repeat, 1, 10),
      perRow: num('per-row', DEFAULTS.perRow, 1, 12),
      paper: role('paper')?.value || DEFAULTS.paper,
      margins: {
        top: num('margin-top', 10, 0, 40), bottom: num('margin-bottom', 10, 0, 40),
        left: num('margin-left', 10, 0, 40), right: num('margin-right', 10, 0, 40),
      },
      pinyin: !!role('pinyin')?.checked,
      pinyinFour: !!role('pinyin-four')?.checked,
      text: inputEl?.value || '',
    };
  }

  /* ---------- 文本 → 字符序列（按模式） ---------- */
  function charsFor(s) {
    const raw = Array.from(s.text.replace(/\s+/g, ''));
    if (s.mode === 'blank') return [];            // 空白纸：只输出空格子
    if (s.mode === 'name') return raw.slice(0, 12); // 姓名一般不超过 12 字
    if (s.mode === 'char') {
      // 逐字练习：每个字重复 N 次，连续排列
      const out = [];
      for (const ch of raw) for (let i = 0; i < s.repeat; i++) out.push(ch);
      return out.slice(0, 240);
    }
    if (s.mode === 'passage') {
      // 原文连续：每字一次，保持顺序
      return raw.slice(0, 240);
    }
    // free：每字重复 N 次
    const out = [];
    for (const ch of raw) for (let i = 0; i < s.repeat; i++) out.push(ch);
    return out.slice(0, 240);
  }

  /* ---------- 分页计算 ---------- */
  function layout(s, chars) {
    const paper = PAPER[s.paper] || PAPER.a4;
    const innerW = paper.w - s.margins.left - s.margins.right;
    const innerH = paper.h - s.margins.top - s.margins.bottom;
    // 格子边长：由每行字数与可用宽度决定（正方形）
    const cellMm = innerW / s.perRow;
    const rowsPerPage = Math.max(1, Math.floor(innerH / cellMm));
    const perPage = rowsPerPage * s.perRow;
    // 空白纸要填满整页；有文字按字数算；无文字且非空白纸则 0 格（显示空提示）
    const needed = s.mode === 'blank' ? perPage * 2 : chars.length;
    const pageCount = Math.ceil(needed / perPage);
    return { paper, innerW, innerH, cellMm, perPage, pageCount, needed };
  }

  /* ---------- 拼音 ---------- */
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

  /* ---------- DOM 渲染 ---------- */
  function makeCell(ch, s, trace, py) {
    const cell = document.createElement('div');
    cell.className = 'hw-cell';
    cell.dataset.grid = s.grid;
    if (s.pinyinFour) cell.dataset.fourline = 'true';

    const glyph = document.createElement('span');
    glyph.className = 'hw-glyph';
    glyph.textContent = ch || '';
    if (trace) {
      glyph.dataset.trace = 'true';
      glyph.style.setProperty('--trace-color', TRACE_COLORS[s.traceColor] || TRACE_COLORS.red);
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
    const chars = charsFor(s);
    const L = layout(s, chars);
    const paper = L.paper;

    // 同步纸张与格子尺寸给 CSS（屏幕与打印共用）
    const root = document.documentElement;
    root.style.setProperty('--page-size', paper.label);
    root.style.setProperty('--margin-top-mm', `${s.margins.top}mm`);
    root.style.setProperty('--margin-right-mm', `${s.margins.right}mm`);
    root.style.setProperty('--margin-bottom-mm', `${s.margins.bottom}mm`);
    root.style.setProperty('--margin-left-mm', `${s.margins.left}mm`);
    sheet.style.setProperty('--paper-w', `${paper.w}mm`);
    sheet.style.setProperty('--margin-x', `${s.margins.left}mm`);
    sheet.style.setProperty('--margin-top', `${s.margins.top}mm`);
    sheet.style.setProperty('--margin-bottom', `${s.margins.bottom}mm`);
    sheet.style.setProperty('--per-row', String(s.perRow));
    sheet.style.setProperty('--cell-size', `${L.cellMm}mm`);
    sheet.style.setProperty('--glyph-size', `${s.fontSize}px`);
    sheet.style.setProperty('--pinyin-size', `${Math.max(10, Math.round(s.fontSize * 0.36))}px`);

    // 拼音表按需加载
    let pyMap = null;
    if (s.pinyin) pyMap = await ensurePinyin();

    // 生成格子
    pagesHost.textContent = '';
    const total = L.needed;
    let index = 0;
    for (let pg = 0; pg < L.pageCount; pg++) {
      const page = document.createElement('div');
      page.className = 'hw-page';
      for (let i = 0; i < L.perPage && index < total; i++, index++) {
        const ch = chars[index] || '';
        // 描红：每个字在「本轮第一次出现」时描红，其余临摹
        const trace = s.trace && isFirstOccurrence(chars, index);
        const py = pyMap && ch ? pyMap.get(ch) || '' : '';
        page.appendChild(makeCell(ch, s, trace, py));
      }
      pagesHost.appendChild(page);
    }

    emptyEl.hidden = chars.length > 0 || s.mode === 'blank';
    if (statsEl) {
      statsEl.textContent = `${msg('charCount').replace('{n}', String(chars.length))} · ${msg('pageCount').replace('{n}', String(L.pageCount))}`;
    }
  }

  function isFirstOccurrence(arr, idx) {
    const ch = arr[idx];
    for (let i = 0; i < idx; i++) if (arr[i] === ch) return false;
    return true;
  }

  /* ---------- 事件 ---------- */
  const update = debounce(() => { render(); }, 80);

  // 文本输入实时更新
  on(inputEl, 'input', update);
  // 所有参数控件
  ['mode', 'grid', 'trace', 'trace-color', 'font-size', 'repeat', 'per-row',
   'paper', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
   'pinyin', 'pinyin-four'].forEach((name) => {
    roles(name).forEach((el) => {
      on(el, 'input', update);
      on(el, 'change', update);
    });
  });

  // 打印：写 CSS 变量已在 render 完成，这里只触发浏览器打印
  on(role('print'), 'click', () => {
    if (!inputEl.value.trim() && state().mode !== 'blank') {
      // 无内容时提示，但不阻塞（用户可能想打印空白纸）
      const err = role('error');
      if (err) { err.textContent = msg('emptyPreview'); err.hidden = false; }
      return;
    }
    trackToolUse();
    window.print();
  });

  // 清空：只清文字，不动排版设置
  on(role('clear'), 'click', () => {
    if (inputEl) inputEl.value = '';
    const err = role('error');
    if (err) { err.hidden = true; err.textContent = ''; }
    render();
  });

  // 恢复默认：所有控件回到 DEFAULTS
  on(role('reset'), 'click', () => {
    roles('mode').forEach((e) => { e.checked = e.value === DEFAULTS.mode; });
    roles('grid').forEach((e) => { e.checked = e.value === DEFAULTS.grid; });
    const setRole = (name, val) => {
      const el = role(name);
      if (el) el.value = String(val);
    };
    setRole('trace-color', DEFAULTS.traceColor);
    setRole('font-size', DEFAULTS.fontSize);
    setRole('repeat', DEFAULTS.repeat);
    setRole('per-row', DEFAULTS.perRow);
    setRole('paper', DEFAULTS.paper);
    setRole('margin-top', DEFAULTS.margins.top);
    setRole('margin-bottom', DEFAULTS.margins.bottom);
    setRole('margin-left', DEFAULTS.margins.left);
    setRole('margin-right', DEFAULTS.margins.right);
    const check = (name, val) => { const el = role(name); if (el) el.checked = val; };
    check('trace', DEFAULTS.trace);
    check('pinyin', DEFAULTS.pinyin);
    check('pinyin-four', DEFAULTS.pinyinFour);
    if (inputEl) inputEl.value = DEFAULTS.text;
    render();
  });

  // 首次渲染
  render();
}

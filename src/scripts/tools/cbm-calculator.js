import { role, roles, on, msg, fmt, clearError, copyText, formatNumber } from '../utils.js';
import { trackToolUse } from '../analytics.js';
import {
  parseDimExpression, calculateVolume, formatCbm, formatCft,
  parseBatchInput, sumBatch, MAX_DIM,
} from '../../lib/cbm.js';

/* 重量单位 → 千克 */
const WEIGHT_TO_KG = { kg: 1, lb: 0.45359237 };
const KG_PER_LB = 0.45359237;

const SEA_KG_PER_CBM = 1000;      // 海运拼箱 W/M：1 m³ 折 1000 kg
const AIR_DIVISOR = 6000;         // 空运体积重：cm³ ÷ 6000 = kg
const LOAD_FACTOR = 0.95;         // 集装箱装载率，留 5% 余量

/* 柜内理论容积（m³）：20GP 33.2 / 40GP 67.7 / 40HC 76.4 */
const CONTAINERS = [
  { key: 'c20', m3: 33.2 },
  { key: 'c40', m3: 67.7 },
  { key: 'c40hc', m3: 76.4 },
];

const OUT_KEYS = [
  'perCbm', 'totalCbm', 'totalCft', 'totalKg', 'totalLb',
  'seaVol', 'wm', 'airVol', 'airCharge', 'c20', 'c40', 'c40hc', 'formula',
];
const ERROR_KEY = {
  empty: 'errEmpty',
  separator: 'errSeparator',
  tooFew: 'errTooFew',
  tooMany: 'errTooMany',
  invalid: 'errInvalid',
  negative: 'errNegative',
  zero: 'errZero',
  qtyNotInteger: 'errQtyNotInteger',
  dimTooLarge: 'errDimTooLarge',
  qtyTooLarge: 'errQtyTooLarge',
};

export default function init() {
  const isZh = (document.documentElement.lang || 'en').toLowerCase().startsWith('zh');
  const unitWord = isZh ? '件' : 'pcs';

  const el = {
    expr: role('expr'), quickQty: role('quickQty'), uom: role('uom'),
    length: role('length'), width: role('width'), height: role('height'), qty: role('qty'),
    weight: role('weight'), weightUnit: role('weightUnit'),
    run: role('run'), clear: role('clear'), copy: role('copy'),
    error: role('error'), qtyHint: role('qtyHint'), resultMeta: role('resultMeta'),
    weightHint: role('weightHint'),
    toDetail: role('toDetail'), toQuick: role('toQuick'),
    batchInput: role('batchInput'), batchRun: role('batchRun'), batchClear: role('batchClear'),
    batchCopy: role('batchCopy'), batchError: role('batchError'), batchResult: role('batchResult'),
    batchRows: role('batchRows'),
  };

  const state = { mode: 'quick', last: null, lastBatch: null, qtyFromExpr: false };

  const put = (key, text) => {
    const node = role(key);
    if (node) node.textContent = text;
  };
  const resetOutputs = () => {
    OUT_KEYS.forEach((k) => put(k, '—'));
    if (el.resultMeta) el.resultMeta.textContent = '';
    state.last = null;
  };
  const showErr = (text) => {
    if (!el.error) return;
    el.error.hidden = false;
    el.error.textContent = text;
  };
  const hideErr = () => { if (el.error) { el.error.hidden = true; el.error.textContent = ''; } };
  const errText = (code) => msg(ERROR_KEY[code] || 'invalidNumber', 'Please enter a valid number');

  /* 读输入框数字：'' → null（未填），非法 → NaN */
  const readInput = (input) => {
    const raw = (input?.value ?? '').trim();
    if (raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
  };

  const syncSuffix = () => {
    const uom = el.uom?.value || 'cm';
    const text = isZh ? `（${uom === 'in' ? 'inch' : uom}）` : ` (${uom === 'in' ? 'in' : uom})`;
    roles('uom-suffix').forEach((node) => { node.textContent = text; });
  };

  /* 快捷模式里件数框的两种状态：尺寸带第 4 个数字时被表达式接管 */
  const setQtyFromExpr = (qty) => {
    state.qtyFromExpr = true;
    if (el.quickQty) {
      el.quickQty.value = String(qty);
      el.quickQty.readOnly = true;
    }
    if (el.qtyHint) el.qtyHint.textContent = fmt('qtySyncNote', { n: qty }, `Quantity set to ${qty} from the dimensions.`);
  };
  /* reset=true：表达式从「带第 4 个数字」退回三组数字时，件数回到默认 1，
   * 否则上一组尺寸的件数会悄悄套用到新尺寸上（37.5*25.5*20.3 变成 5 件的结果） */
  const releaseQty = (reset = false) => {
    state.qtyFromExpr = false;
    if (el.quickQty) {
      el.quickQty.readOnly = false;
      if (reset) el.quickQty.value = '1';
    }
    if (el.qtyHint) el.qtyHint.textContent = msg('qtyHint', 'Defaults to 1.');
  };

  /* 取当前模式下的尺寸与件数；失败时返回 { ok:false, code } */
  const collect = () => {
    if (state.mode === 'quick') {
      const parsed = parseDimExpression(el.expr?.value);
      if (!parsed.ok) return { ok: false, code: parsed.code };
      let qty = parsed.qty;
      if (parsed.hasQty) {
        setQtyFromExpr(parsed.qty);
      } else {
        releaseQty();
        const typed = readInput(el.quickQty);
        if (Number.isNaN(typed)) return { ok: false, code: 'invalid' };
        if (typed !== null && typed < 0) return { ok: false, code: 'negative' };
        if (typed !== null && typed !== 0 && !Number.isInteger(typed)) return { ok: false, code: 'qtyNotInteger' };
        qty = typed === null || typed === 0 ? 1 : typed;
      }
      return { ok: true, dims: parsed.dims, qty, fromExpr: parsed.hasQty };
    }

    /* 详细模式：三个尺寸必填，件数留空按 1 */
    const dims = [readInput(el.length), readInput(el.width), readInput(el.height)];
    if (dims.some((n) => n === null)) return { ok: false, code: 'empty', partial: true };
    if (dims.some((n) => Number.isNaN(n))) return { ok: false, code: 'invalid' };
    if (dims.some((n) => n < 0)) return { ok: false, code: 'negative' };
    if (dims.some((n) => n === 0)) return { ok: false, code: 'zero' };
    if (dims.some((n) => n > MAX_DIM)) return { ok: false, code: 'dimTooLarge' };

    const qtyRaw = readInput(el.qty);
    if (Number.isNaN(qtyRaw)) return { ok: false, code: 'invalid' };
    if (qtyRaw !== null && qtyRaw < 0) return { ok: false, code: 'negative' };
    if (qtyRaw !== null && qtyRaw !== 0 && !Number.isInteger(qtyRaw)) return { ok: false, code: 'qtyNotInteger' };
    return { ok: true, dims, qty: qtyRaw === null || qtyRaw === 0 ? 1 : qtyRaw, fromExpr: false };
  };

  /* 统一的渲染入口：单件体积、总体积、立方英尺与全部重量/柜量指标都从这里出 */
  const render = (dims, qty, uom, fromExpr) => {
    const vol = calculateVolume({ dims, qty, uom });
    const perCBM = vol.perCbm;
    const totalCBM = vol.totalCbm;

    put('perCbm', formatCbm(perCBM));
    put('totalCbm', formatCbm(totalCBM));
    put('totalCft', formatCft(vol.totalCft));

    const unitText = uom === 'in' ? 'in' : uom;
    if (el.resultMeta) {
      el.resultMeta.textContent = `${dims.map((d) => formatNumber(d, 4)).join(' × ')} ${unitText} × ${qty} ${unitWord}`
        + (fromExpr ? ` · ${msg('qtyFromExpr', 'Quantity from dimensions')}` : '');
    }

    /* 重量：没填就只算体积，重量与计费重保持「—」 */
    const weight = readInput(el.weight);
    if (weight === null || weight === 0 || Number.isNaN(weight)) {
      ['totalKg', 'totalLb', 'seaVol', 'wm', 'airVol', 'airCharge'].forEach((k) => put(k, '—'));
    } else {
      const totalKg = weight * (WEIGHT_TO_KG[el.weightUnit?.value] || 1) * qty;
      const seaVol = totalCBM * SEA_KG_PER_CBM;
      const airVol = (totalCBM * 1000000) / AIR_DIVISOR;

      put('totalKg', formatNumber(totalKg, 3));
      put('totalLb', formatNumber(totalKg / KG_PER_LB, 3));
      put('seaVol', formatNumber(seaVol, 3));
      /* 海运拼箱计费吨：按体积（m³）与重量（吨）取大者 */
      put('wm', formatNumber(Math.max(totalCBM, totalKg / 1000), 3));
      put('airVol', formatNumber(airVol, 3));
      /* 空运计费重：实重与体积重取大者 */
      put('airCharge', formatNumber(Math.max(totalKg, airVol), 3));
    }

    /* 集装箱可装件数：按单件体积占用柜内容积估算 */
    CONTAINERS.forEach((c) => {
      if (perCBM <= 0) { put(c.key, '—'); return; }
      put(c.key, String(Math.floor((c.m3 * LOAD_FACTOR) / perCBM)));
    });

    const m = vol.meters;
    const formula = [
      `${dims.map((d) => formatNumber(d, 4)).join(' × ')} ${unitText}`,
      `= ${formatNumber(m.l, 6)} × ${formatNumber(m.w, 6)} × ${formatNumber(m.h, 6)} m`,
      `${msg('perCbmLabel', 'Per unit')} = ${formatCbm(perCBM)} CBM`,
      qty > 1
        ? `${formatCbm(perCBM)} × ${qty} = ${formatCbm(totalCBM)} CBM（${msg('totalCbmLabel', 'Total')}）`
        : `${msg('totalCbmLabel', 'Total')} = ${formatCbm(totalCBM)} CBM`,
      `${msg('totalCftLabel', 'Cubic feet')} = ${formatCft(vol.totalCft)} ft³`,
    ].join('\n');
    put('formula', formula);

    state.last = {
      dims: [...dims], qty, uom, unitText,
      perCbm: perCBM, totalCbm: totalCBM, totalCft: vol.totalCft,
    };
    return state.last;
  };

  /* quiet=true：输入过程中的静默校验，不弹错误，只清掉旧结果 */
  const compute = ({ quiet = false } = {}) => {
    const picked = collect();
    if (!picked.ok) {
      resetOutputs();
      /* 详细模式三边没填完 / 输入中途：只清结果，不打扰 */
      if (picked.partial || quiet) { hideErr(); return; }
      showErr(errText(picked.code));
      return;
    }
    hideErr();
    const uom = el.uom?.value || 'cm';
    render(picked.dims, picked.qty, uom, picked.fromExpr);
  };

  /* ---------- 模式切换：尽量保留已输入的数据 ---------- */
  const fillDetailFromQuick = () => {
    const parsed = parseDimExpression(el.expr?.value);
    if (!parsed.ok) return;
    if (el.length) el.length.value = String(parsed.dims[0]);
    if (el.width) el.width.value = String(parsed.dims[1]);
    if (el.height) el.height.value = String(parsed.dims[2]);
    const qty = parsed.hasQty ? parsed.qty : (readInput(el.quickQty) || 1);
    if (el.qty) el.qty.value = String(qty);
  };

  const fillQuickFromDetail = () => {
    const dims = [readInput(el.length), readInput(el.width), readInput(el.height)];
    if (dims.some((n) => n === null || Number.isNaN(n))) return;
    const qtyRaw = readInput(el.qty);
    const qty = qtyRaw === null || qtyRaw === 0 ? 1 : qtyRaw;
    /* 件数不是 1 时把件数一起写进表达式，切回来一眼能看出算的是几件 */
    if (el.expr) el.expr.value = (qty === 1 ? dims : [...dims, qty]).join('×');
    if (qty === 1) {
      if (el.quickQty) el.quickQty.value = '1';
      releaseQty();
    } else {
      setQtyFromExpr(qty);
    }
  };

  const setMode = (next) => {
    if (next !== 'quick' && next !== 'detail') return;
    if (next === state.mode) return;
    const target = state.mode;
    state.mode = next;
    roles('mode').forEach((r) => { r.checked = r.value === next; });
    document.querySelectorAll('[data-panel]').forEach((panel) => {
      panel.hidden = panel.getAttribute('data-panel') !== next;
    });
    if (next === 'detail' && target === 'quick') fillDetailFromQuick();
    if (next === 'quick' && target === 'detail') fillQuickFromDetail();
    if (el.weightHint) el.weightHint.hidden = next === 'detail';
    resetOutputs();
    hideErr();
    compute();
  };

  /* ---------- 单组计算器事件 ---------- */
  on(el.expr, 'input', () => {
    /* 带第 4 个数字时件数框跟随表达式；退回三组数字则交还控制权并把件数复位为 1 */
    const parsed = parseDimExpression(el.expr?.value);
    if (parsed.ok && parsed.hasQty) setQtyFromExpr(parsed.qty);
    else if (parsed.ok) releaseQty(state.qtyFromExpr);
    compute({ quiet: true });
  });
  on(el.expr, 'change', () => compute());
  on(el.expr, 'blur', () => compute());
  on(el.expr, 'keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); compute(); } });

  ['length', 'width', 'height', 'qty'].forEach((k) => on(el[k], 'input', () => compute({ quiet: true })));
  ['length', 'width', 'height', 'qty', 'weight'].forEach((k) => on(el[k], 'blur', () => compute()));
  on(el.quickQty, 'input', () => compute({ quiet: true }));
  on(el.weight, 'input', () => compute({ quiet: true }));
  on(el.weightUnit, 'change', () => compute());
  on(el.uom, 'change', () => {
    syncSuffix();
    compute();
  });
  roles('mode').forEach((r) => on(r, 'change', () => setMode(r.value)));
  on(el.toDetail, 'click', () => setMode('detail'));
  on(el.toQuick, 'click', () => setMode('quick'));

  on(el.run, 'click', () => {
    compute();
    if (!el.error || el.error.hidden) trackToolUse('calculate');
  });

  on(el.clear, 'click', () => {
    if (el.expr) el.expr.value = '';
    [el.length, el.width, el.height, el.weight].forEach((node) => { if (node) node.value = ''; });
    if (el.qty) el.qty.value = '';
    if (el.quickQty) el.quickQty.value = '1';
    releaseQty();
    resetOutputs();
    clearError();
    hideErr();
  });

  on(el.copy, 'click', () => {
    if (!state.last) { copyText(''); return; }
    const r = state.last;
    const lines = [
      `${msg('exprLabel', 'Dimensions')}: ${r.dims.map((d) => formatNumber(d, 4)).join(' × ')} ${r.unitText} × ${r.qty} ${unitWord}`,
      `${msg('perCbmLabel', 'Per unit')}: ${formatCbm(r.perCbm)} CBM`,
      `${msg('totalCbmLabel', 'Total')}: ${formatCbm(r.totalCbm)} CBM`,
      `${msg('totalCftLabel', 'Cubic feet')}: ${formatCft(r.totalCft)} ft³`,
    ];
    copyText(lines.join('\n'));
  });

  /* ---------- 批量计算（独立区域） ---------- */
  const showBatchErr = (lines) => {
    if (!el.batchError) return;
    el.batchError.hidden = false;
    el.batchError.textContent = lines.join('\n');
  };
  const hideBatchErr = () => { if (el.batchError) { el.batchError.hidden = true; el.batchError.textContent = ''; } };

  const runBatch = () => {
    const uom = el.uom?.value || 'cm';
    const parsed = parseBatchInput(el.batchInput?.value, { uom });
    if (parsed.errors.length) {
      const lines = parsed.errors.slice(0, 5).map((e) => fmt('errLine', { line: e.line, msg: errText(e.code) }, `Line ${e.line}: ${errText(e.code)}`));
      if (parsed.errors.length > 5) lines.push(`… (+${parsed.errors.length - 5})`);
      showBatchErr(lines);
    } else {
      hideBatchErr();
    }
    if (!parsed.rows.length) {
      if (!parsed.errors.length) showBatchErr([msg('batchEmpty', 'Enter at least one line of dimensions')]);
      if (el.batchResult) el.batchResult.hidden = true;
      state.lastBatch = null;
      return;
    }
    if (el.batchResult) el.batchResult.hidden = false;
    if (el.batchRows) {
      const unitText = uom === 'in' ? 'in' : uom;
      el.batchRows.replaceChildren(...parsed.rows.map((row) => {
        const tr = document.createElement('tr');
        const cells = [
          String(row.line),
          `${row.dims.map((d) => formatNumber(d, 4)).join(' × ')} ${unitText}`,
          String(row.qty),
          formatCbm(row.perCbm),
          formatCbm(row.totalCbm),
        ];
        cells.forEach((text, i) => {
          const td = document.createElement('td');
          td.textContent = text;
          tr.appendChild(td);
        });
        return tr;
      }));
    }
    const sum = sumBatch(parsed.rows);
    put('batchKinds', String(sum.kinds));
    put('batchQty', String(sum.qty));
    put('batchCbm', formatCbm(sum.totalCbm));
    put('batchCft', formatCft(sum.totalCft));
    state.lastBatch = { rows: parsed.rows, sum, uom, unitText: uom === 'in' ? 'in' : uom };
  };

  on(el.batchRun, 'click', runBatch);
  on(el.batchClear, 'click', () => {
    if (el.batchInput) el.batchInput.value = '';
    if (el.batchResult) el.batchResult.hidden = true;
    hideBatchErr();
    state.lastBatch = null;
  });
  on(el.batchCopy, 'click', () => {
    const r = state.lastBatch;
    if (!r) { copyText(''); return; }
    const lines = r.rows.map((row) => `${row.dims.map((d) => formatNumber(d, 4)).join(' × ')} ${r.unitText} × ${row.qty} ${unitWord} = ${formatCbm(row.totalCbm)} CBM`);
    lines.push(`${msg('batchTotalQty', 'Total quantity')}: ${r.sum.qty}`);
    lines.push(`${msg('batchTotalCbm', 'Total volume')}: ${formatCbm(r.sum.totalCbm)} CBM`);
    lines.push(`${msg('batchTotalCft', 'Total cubic feet')}: ${formatCft(r.sum.totalCft)} ft³`);
    copyText(lines.join('\n'));
  });

  /* ---------- 初始化 ---------- */
  syncSuffix();
  if (el.weightHint) el.weightHint.hidden = state.mode === 'detail';
  document.querySelectorAll('[data-panel]').forEach((panel) => {
    panel.hidden = panel.getAttribute('data-panel') !== state.mode;
  });
  releaseQty();
  /* 首屏还没输入，静默渲染：不弹「请先输入尺寸」，只在点计算或失焦后才提示 */
  compute({ quiet: true });
}

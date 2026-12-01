import { role, roles, on, msg, showError, clearError, formatNumber } from '../utils.js';
import { trackToolUse } from '../analytics.js';

/* 尺寸单位 → 厘米的换算系数 */
const UOM_TO_CM = { cm: 1, in: 2.54 };
/* 重量单位 → 千克的换算系数 */
const WEIGHT_TO_KG = { kg: 1, lb: 0.45359237 };
const KG_PER_LB = 0.45359237;

const CFT_PER_CBM = 35.3146667;   // 1 m³ = 35.3147 ft³
const SEA_KG_PER_CBM = 1000;      // 海运拼箱 W/M：1 m³ 折 1000 kg
const AIR_DIVISOR = 6000;         // 空运体积重：cm³ ÷ 6000 = kg
const LOAD_FACTOR = 0.95;         // 集装箱装载率，留 5% 余量

/* 柜内理论容积（m³）：20GP 33.2 / 40GP 67.7 / 40HC 76.4 */
const CONTAINERS = [
  { key: 'c20', m3: 33.2 },
  { key: 'c40', m3: 67.7 },
  { key: 'c40hc', m3: 76.4 },
];

const DIM_KEYS = ['length', 'width', 'height'];
const OUT_KEYS = [
  'perCbm', 'totalCbm', 'totalCft', 'totalKg', 'totalLb',
  'seaVol', 'wm', 'airVol', 'airCharge', 'c20', 'c40', 'c40hc', 'formula',
];

export default function init() {
  const put = (key, text) => {
    const el = role(key);
    if (el) el.textContent = text;
  };

  const resetOutputs = () => OUT_KEYS.forEach((k) => put(k, '—'));

  /* 读数字：'' → null（未填），非法 → NaN */
  const readNum = (key) => {
    const raw = role(key)?.value.trim() ?? '';
    if (raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };

  /* 单位切换时同步尺寸标签后面的单位文字 */
  const syncSuffix = () => {
    const uom = role('uom')?.value || 'cm';
    const text = uom === 'in' ? '（inch）' : '（cm）';
    roles('uom-suffix').forEach((el) => { el.textContent = text; });
  };

  const compute = () => {
    const dims = DIM_KEYS.map(readNum);
    const weight = readNum('weight');
    const qtyRaw = readNum('qty');

    /* 尺寸没填完：清空结果，不报错 */
    if (dims.some((n) => n === null)) {
      resetOutputs();
      clearError();
      return;
    }
    if (dims.some((n) => Number.isNaN(n)) || Number.isNaN(weight)) {
      showError(msg('invalidNumber', 'Please enter a valid number'));
      return;
    }
    clearError();

    const uom = role('uom')?.value || 'cm';
    const unitToCm = UOM_TO_CM[uom] || 1;
    /* 件数留空按 1 件算，避免用户只想看单件体积时不出结果 */
    const qty = qtyRaw && qtyRaw >= 1 ? Math.floor(qtyRaw) : 1;

    const l = dims[0] * unitToCm;
    const w = dims[1] * unitToCm;
    const h = dims[2] * unitToCm;

    const perCBM = (l * w * h) / 1000000;
    const totalCBM = perCBM * qty;

    put('perCbm', formatNumber(perCBM, 6));
    put('totalCbm', formatNumber(totalCBM, 6));
    put('totalCft', formatNumber(totalCBM * CFT_PER_CBM, 3));

    /* 重量：没填就只算体积，重量与计费重保持「—」 */
    if (weight === null || weight === 0) {
      ['totalKg', 'totalLb', 'seaVol', 'wm', 'airVol', 'airCharge'].forEach((k) => put(k, '—'));
    } else {
      const totalKg = weight * (WEIGHT_TO_KG[role('weightUnit')?.value] || 1) * qty;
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

    const dimLine = `${formatNumber(l, 4)} × ${formatNumber(w, 4)} × ${formatNumber(h, 4)} ÷ 1,000,000 = ${formatNumber(perCBM, 6)} CBM`;
    put('formula', qty > 1
      ? `${dimLine}（单件）\n${formatNumber(perCBM, 6)} × ${qty} = ${formatNumber(totalCBM, 6)} CBM（总）`
      : `${dimLine}（单件）`);
  };

  DIM_KEYS.forEach((k) => on(role(k), 'input', compute));
  on(role('weight'), 'input', compute);
  on(role('qty'), 'input', compute);
  on(role('uom'), 'change', () => { syncSuffix(); compute(); });
  on(role('weightUnit'), 'change', compute);

  on(role('run'), 'click', () => {
    compute();
    if (!role('error') || role('error').hidden) trackToolUse('calculate');
  });

  on(role('clear'), 'click', () => {
    ['length', 'width', 'height', 'weight', 'qty'].forEach((k) => {
      const el = role(k);
      if (el) el.value = '';
    });
    resetOutputs();
    clearError();
  });

  syncSuffix();
  compute();
}

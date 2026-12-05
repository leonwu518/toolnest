/* CBM 计算核心：纯函数，无 DOM 依赖，供浏览器脚本与单元测试共用。
 *
 * 口径约定（与页面文案、验收用例保持一致）：
 * - 内部统一换算成「米」再相乘，避免 37.5 × 25.5 × 20.3 这种厘米直乘后再除 1e6 的精度损失；
 * - 单件体积 = 长 × 宽 × 高（米），绝不乘件数；
 * - 总体积 = 单件体积 × 件数，只乘一次；
 * - 立方英尺由「总体积」换算，不是单件体积；
 * - 舍入只发生在展示层，计算链路上不做任何提前舍入。
 */

/** 1 m³ = 35.3146667 ft³ */
export const CFT_PER_CBM = 35.3146667;

/** 尺寸单位 → 米 */
export const UOM_TO_M = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254 };

/** 尺寸单位下拉选项（页面渲染顺序） */
export const UOM_OPTIONS = ['cm', 'mm', 'm', 'in'];

/** 单边长度上限（按输入单位计），超过基本是误把毫米当厘米 */
export const MAX_DIM = 100000;
/** 件数上限，防止 1e21 之类的输入把结果显示成科学计数 */
export const MAX_QTY = 10000000;
/** 体积上限（m³）：一个 40HC 约 76 m³，1e9 已远超任何真实场景 */
export const MAX_CBM = 1e9;

const SEPARATORS = /[×✕✖⨯xX*＊·∙]/g;
const NUMBER_RE = /^\d+(?:\.\d+)?$|^\.\d+$/;

/** 将 37.5*25.5×20.3X12 之类的表达式切成数字串（保留空串，用于识别连续分隔符） */
export function splitDimensions(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return [];
  return text.replace(SEPARATORS, '*').split('*').map((s) => s.trim());
}

/**
 * 解析尺寸表达式。
 * 返回 { ok: true, dims: [l, w, h], qty, hasQty } 或 { ok: false, code }
 * code：empty | separator | invalid | negative | zero | tooFew | tooMany |
 *       qtyNotInteger | dimTooLarge | qtyTooLarge
 */
export function parseDimExpression(raw) {
  const parts = splitDimensions(raw);
  if (parts.length === 0) return { ok: false, code: 'empty' };
  if (parts.some((p) => p === '')) return { ok: false, code: 'separator' };
  if (parts.length < 3) return { ok: false, code: 'tooFew' };
  if (parts.length > 4) return { ok: false, code: 'tooMany' };

  const numbers = [];
  for (const part of parts) {
    if (part.startsWith('-')) return { ok: false, code: 'negative' };
    /* 允许 + 号前缀，其余一律按非法字符处理（全角数字、"3 7.5" 等） */
    const cleaned = part.startsWith('+') ? part.slice(1) : part;
    if (!NUMBER_RE.test(cleaned)) return { ok: false, code: 'invalid' };
    const value = Number(cleaned);
    if (!Number.isFinite(value)) return { ok: false, code: 'invalid' };
    if (value === 0) return { ok: false, code: 'zero' };
    numbers.push(value);
  }

  const dims = numbers.slice(0, 3);
  if (dims.some((d) => d > MAX_DIM)) return { ok: false, code: 'dimTooLarge' };

  const hasQty = numbers.length === 4;
  let qty = 1;
  if (hasQty) {
    const raw4 = numbers[3];
    if (!Number.isInteger(raw4)) return { ok: false, code: 'qtyNotInteger' };
    if (raw4 > MAX_QTY) return { ok: false, code: 'qtyTooLarge' };
    qty = raw4;
  }

  return { ok: true, dims, qty, hasQty };
}

/**
 * 计算体积。dims 为「按 uom 单位」的三边。
 * qty 缺省按 1 件；内部不做任何舍入。
 */
export function calculateVolume({ dims, qty = 1, uom = 'cm' } = {}) {
  const factor = UOM_TO_M[uom] ?? UOM_TO_M.cm;
  const [l, w, h] = dims || [];
  const meters = [l * factor, w * factor, h * factor];
  const perCbm = meters[0] * meters[1] * meters[2];
  const count = Number.isFinite(qty) && qty > 0 ? qty : 1;
  const totalCbm = perCbm * count;
  const totalCft = totalCbm * CFT_PER_CBM;
  return {
    perCbm,
    totalCbm,
    totalCft,
    qty: count,
    meters: { l: meters[0], w: meters[1], h: meters[2] },
    cbmPerCft: CFT_PER_CBM,
  };
}

/** 十进制定点四舍五入（远离零方向）。
 * 先把数字拆成「尾数 + 指数」的十进制写法再移位，避免 0.2329425 这种二进制近似
 * 被 toFixed 向下取整成 0.232942（也避免 4e-7 这类科学计数串拼接成非法数字）。 */
export function roundDecimal(value, digits = 6) {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** digits;
  const [mantissa, exponent = '0'] = String(value).split('e');
  const shifted = Number(`${mantissa}e${Number(exponent) + digits}`);
  if (!Number.isFinite(shifted)) return value;
  const rounded = Math.sign(shifted) * Math.round(Math.abs(shifted));
  return rounded / factor;
}

/** 定点格式化：默认 6 位小数，保留尾随零（0.6 → "0.600000"） */
export function formatCbm(value, digits = 6) {
  if (!Number.isFinite(value)) return '—';
  return roundDecimal(value, digits).toFixed(digits);
}

/** 立方英尺默认 3 位小数 */
export function formatCft(value, digits = 3) {
  if (!Number.isFinite(value)) return '—';
  return roundDecimal(value, digits).toFixed(digits);
}

/**
 * 批量输入：每行一组「长×宽×高×件数」，件数可省略（按 1 件）。
 * 返回 { ok, rows: [{ line, raw, perCbm, totalCbm, qty, dims }], errors: [{ line, code }] }
 * 任一行有错时 ok = false，但仍返回能算出来的行，方便用户逐行修正。
 */
export function parseBatchInput(raw, { uom = 'cm' } = {}) {
  const lines = String(raw ?? '').split(/\r?\n/);
  const rows = [];
  const errors = [];
  lines.forEach((line, index) => {
    const text = line.trim();
    if (!text) return;
    const parsed = parseDimExpression(text);
    if (!parsed.ok) {
      errors.push({ line: index + 1, code: parsed.code, raw: text });
      return;
    }
    const vol = calculateVolume({ dims: parsed.dims, qty: parsed.qty, uom });
    rows.push({
      line: index + 1,
      raw: text,
      dims: parsed.dims,
      qty: vol.qty,
      perCbm: vol.perCbm,
      totalCbm: vol.totalCbm,
      totalCft: vol.totalCft,
    });
  });
  return { ok: errors.length === 0 && rows.length > 0, rows, errors };
}

/** 批量合计：件数之和、各包装总体积之和 */
export function sumBatch(rows = []) {
  return rows.reduce(
    (acc, r) => ({
      qty: acc.qty + r.qty,
      totalCbm: acc.totalCbm + r.totalCbm,
      totalCft: acc.totalCft + r.totalCft,
      kinds: acc.kinds + 1,
    }),
    { qty: 0, totalCbm: 0, totalCft: 0, kinds: 0 },
  );
}

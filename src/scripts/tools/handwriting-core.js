/* 田字格字帖生成器 · 纯逻辑核心（零 DOM 依赖，可独立单测）
 *
 * 固定版式（对应设计稿）：
 *   A4 210×297mm，左右边距 16mm / 上下边距 14mm → 可用 178×269mm
 *   格子 16mm 正方 + 格间距 2mm → 每行 10 格（178mm），每页 15 行（268mm）
 *   = 150 格/页，格子彼此留白，观感更清爽
 * 所有「字符 → 格子 → 分页」的换算都在此完成，渲染层只负责把结果写进 DOM。
 */

export const LAYOUT = Object.freeze({
  paperW: 210, paperH: 297,
  marginX: 16, marginY: 14,
  cellMm: 16, gapMm: 2, perRow: 10, rowsPerPage: 15,
});

export const PER_PAGE = LAYOUT.perRow * LAYOUT.rowsPerPage; // 150

/** 描红三档：demo 全文示范（深色）/ trace 全文描红（浅灰）/ blank 只描空格（首字示范，其余浅灰） */
export const TRACE_MODES = ['demo', 'trace', 'blank'];

/** 逐字练习：仅保留汉字逐格书写；原文连续：保留标点在内按顺序书写 */
export const COMPOSE_MODES = ['char', 'passage'];

/** 是否汉字（基本区 + 扩展 A） */
const isHan = (ch) => /[一-龥㐀-䶵]/.test(ch);

/**
 * 把输入文本按内容模式转成字符序列。
 * @param {string} text 原始输入
 * @param {'free'|'name'|'blank'} contentMode 内容模式
 * @param {number} limit 最多保留字数（默认 240）
 */
export function toChars(text, contentMode = 'free', limit = 240) {
  const raw = Array.from(String(text || '').replace(/\s+/g, ''));
  if (contentMode === 'blank') return [];
  if (contentMode === 'name') return raw.slice(0, 12);
  return raw.slice(0, limit);
}

/**
 * 按排版模式把字符序列展开为待写字序列（每格一字，不重复）。
 * 逐字练习(char)：过滤标点，只保留汉字逐格书写（适合单字精练）。
 * 原文连续(passage)：保留全部字符（含标点）按序书写（适合古诗、短文）。
 */
export function compose(chars, composeMode = 'char') {
  if (composeMode === 'passage') return chars.slice();
  return chars.filter(isHan);
}

/**
 * 决定某个格子里的字是否描红（返回 true 表示用浅灰描红，false 表示深色示范）。
 * demo：全部深色；trace：全部浅灰；blank：每个字第一次出现深色，其后浅灰。
 */
export function isTraced(sequence, index, traceMode) {
  if (traceMode === 'trace') return true;
  if (traceMode === 'blank') {
    const ch = sequence[index];
    for (let i = 0; i < index; i++) if (sequence[i] === ch) return true;
    return false;
  }
  return false; // demo 或未指定
}

/** 计算分页：返回每页的字序列（二维数组），空白模式填满整页。 */
export function paginate(sequence, contentMode = 'free') {
  if (contentMode === 'blank') {
    return Array.from({ length: 2 }, () => Array.from({ length: PER_PAGE }, () => ''));
  }
  if (sequence.length === 0) return [];
  const pages = [];
  for (let i = 0; i < sequence.length; i += PER_PAGE) {
    pages.push(sequence.slice(i, i + PER_PAGE));
  }
  return pages;
}

/** 供 UI 头部显示：页数与格子规格摘要。 */
export function summary(pageCount) {
  return { pageCount, gridMm: LAYOUT.cellMm, rowsPerPage: LAYOUT.rowsPerPage, perRow: LAYOUT.perRow };
}

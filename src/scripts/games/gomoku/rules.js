/**
 * 五子棋规则引擎（纯函数，无 DOM、无副作用）
 *
 * 坐标：x 从左到右 0..14，y 从上到下 0..14。
 * 棋盘用 Uint8Array(225) 表示，索引 = y * 15 + x。
 * 黑方先行。
 */

export const SIZE = 15;
export const CELLS = SIZE * SIZE;

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

/** 四个方向：横、竖、右下斜、右上斜。用于连子与扫描。 */
export const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export const idx = (x, y) => y * SIZE + x;
export const inside = (x, y) => x >= 0 && x < SIZE && y >= 0 && y < SIZE;

export function createBoard() {
  return new Uint8Array(CELLS);
}

export function opponent(color) {
  return color === BLACK ? WHITE : BLACK;
}

/** 棋盘是否已满（平局判定的前置条件） */
export function isFull(board) {
  for (let i = 0; i < CELLS; i += 1) if (board[i] === EMPTY) return false;
  return true;
}

export function emptyCount(board) {
  let n = 0;
  for (let i = 0; i < CELLS; i += 1) if (board[i] === EMPTY) n += 1;
  return n;
}

/**
 * 以 (x, y) 为落点，沿四个方向检查是否形成五连（含长连，自由规则）。
 * 返回 { color, cells: [[x,y], ...], dir } 或 null。
 */
export function checkWinAt(board, x, y, color) {
  if (!inside(x, y) || board[idx(x, y)] !== color) return null;

  for (const [dx, dy] of DIRS) {
    const cells = [[x, y]];

    // 正向
    for (let step = 1; step < SIZE; step += 1) {
      const nx = x + dx * step;
      const ny = y + dy * step;
      if (!inside(nx, ny) || board[idx(nx, ny)] !== color) break;
      cells.push([nx, ny]);
    }
    // 反向（插到前面，保证 cells 沿同一方向有序）
    const back = [];
    for (let step = 1; step < SIZE; step += 1) {
      const nx = x - dx * step;
      const ny = y - dy * step;
      if (!inside(nx, ny) || board[idx(nx, ny)] !== color) break;
      back.push([nx, ny]);
    }
    if (back.length) cells.unshift(...back.reverse());

    if (cells.length >= 5) return { color, cells, dir: [dx, dy] };
  }
  return null;
}

/** 扫描全盘，返回获胜方（用于加载局面/测试）；无胜者返回 0。 */
export function scanWinner(board) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const c = board[idx(x, y)];
      if (c === EMPTY) continue;
      const win = checkWinAt(board, x, y, c);
      if (win) return c;
    }
  }
  return EMPTY;
}

/** 坐标记法：列 A–O，行号自下而上 1–15。H8 即天元。 */
export function pointName(x, y) {
  if (!inside(x, y)) return '';
  return `${String.fromCharCode(65 + x)}${SIZE - y}`;
}

/** "H8" → { x, y }；非法返回 null */
export function parsePoint(name) {
  const m = /^([A-Oa-o])(1[0-5]|[1-9])$/.exec(String(name || '').trim());
  if (!m) return null;
  return { x: m[1].toUpperCase().charCodeAt(0) - 65, y: SIZE - Number(m[2]) };
}

/** 从棋盘直接还原某方的全部棋子（调试/测试用） */
export function stonesOf(board, color) {
  const out = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (board[idx(x, y)] === color) out.push([x, y]);
    }
  }
  return out;
}

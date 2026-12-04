/**
 * 围棋规则内核（纯函数，无 DOM、无副作用）
 *
 * 坐标：x 从左到右 0..size-1，y 从上到下 0..size-1。
 * 棋盘用 Uint8Array(size²) 表示，索引 = y * size + x。
 * 黑方先行。这里只回答「这一手能不能下、提掉哪些子、劫在哪里」，
 * 对局流程（停一手、终局确认、悔棋）在 game.js。
 */

export const SIZES = [9, 13, 19];

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export const RULESETS = ['chinese', 'japanese'];

/** 贴目：中国规则 7.5 目（数子法），日本规则 6.5 目（数目法） */
export const KOMI = { chinese: 7.5, japanese: 6.5 };

/** 非法尺寸一律回落到 19 路，避免 UI 传字符串时棋盘错位 */
export function normalizeSize(size) {
  const n = Number(size);
  return SIZES.includes(n) ? n : 19;
}

export function normalizeRuleset(ruleset) {
  return ruleset === 'japanese' ? 'japanese' : 'chinese';
}

export const idx = (size, x, y) => y * size + x;
export const xOf = (size, i) => i % size;
export const yOf = (size, i) => Math.floor(i / size);
export const inside = (size, x, y) => x >= 0 && x < size && y >= 0 && y < size;
export const opponent = (color) => (color === BLACK ? WHITE : BLACK);
export const createBoard = (size) => new Uint8Array(size * size);

/** 四邻的索引数组；边上自动少项，不返回越界坐标 */
export function neighbors(size, i) {
  const x = i % size;
  const y = (i - x) / size;
  const out = [];
  if (y > 0) out.push(i - size);
  if (y < size - 1) out.push(i + size);
  if (x > 0) out.push(i - 1);
  if (x < size - 1) out.push(i + 1);
  return out;
}

/**
 * 取连通棋块：同色四邻连通，返回棋子与「气」（相邻空点，已去重）。
 * 空点返回 null。
 */
export function collectGroup(board, size, start) {
  if (start < 0 || start >= board.length || board[start] === EMPTY) return null;

  const color = board[start];
  const stones = [];
  const liberties = [];
  const seen = new Uint8Array(board.length);
  const seenLiberty = new Uint8Array(board.length);
  const stack = [start];
  seen[start] = 1;

  while (stack.length) {
    const i = stack.pop();
    stones.push(i);
    for (const n of neighbors(size, i)) {
      if (board[n] === EMPTY) {
        if (!seenLiberty[n]) {
          seenLiberty[n] = 1;
          liberties.push(n);
        }
      } else if (board[n] === color && !seen[n]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }

  return { color, stones, liberties };
}

/** 某一方的全部棋子索引（终局标记、统计用） */
export function stonesOf(board, color) {
  const out = [];
  for (let i = 0; i < board.length; i += 1) if (board[i] === color) out.push(i);
  return out;
}

/**
 * 尝试落子，返回结果而不改原棋盘。
 *
 * 处理顺序与真实规则一致：
 *   1. 空点 / 劫争禁着点
 *   2. 落子后先提掉对方无气的棋块
 *   3. 再判断自己是否无气（自杀）——能提子就不算自杀
 *   4. 单子提单子且自身只剩一气，形成劫，记录禁着点
 *
 * opts.koPoint      上一手提劫后不能立即回提的点（-1 表示无）
 * opts.positionKeys 局面哈希集合；传入时启用全局同形（超级劫）判定
 */
export function analyzeMove(board, size, x, y, color, opts = {}) {
  const { koPoint = -1, positionKeys = null } = opts;

  if (!inside(size, x, y)) return { ok: false, reason: 'out_of_bounds' };
  if (color !== BLACK && color !== WHITE) return { ok: false, reason: 'bad_color' };

  const at = idx(size, x, y);
  if (board[at] !== EMPTY) return { ok: false, reason: 'occupied' };
  if (at === koPoint) return { ok: false, reason: 'ko' };

  const next = board.slice();
  next[at] = color;

  const opp = opponent(color);
  const captured = [];
  for (const n of neighbors(size, at)) {
    if (next[n] !== opp) continue;
    const group = collectGroup(next, size, n);
    if (!group || group.liberties.length > 0) continue;
    for (const stone of group.stones) {
      next[stone] = EMPTY;
      captured.push(stone);
    }
  }

  const own = collectGroup(next, size, at);
  if (!own || own.liberties.length === 0) {
    return { ok: false, reason: 'suicide', board: next, captured: [] };
  }

  let nextKo = -1;
  if (
    captured.length === 1
    && own.stones.length === 1
    && own.liberties.length === 1
    && own.liberties[0] === captured[0]
  ) {
    nextKo = captured[0];
  }

  if (positionKeys && positionKeys.has(positionKey(next, size))) {
    return { ok: false, reason: 'superko', board: next, captured };
  }

  return { ok: true, board: next, captured, koPoint: nextKo, group: own };
}

/**
 * 局面哈希（忽略轮次）：两个独立 32 位 FNV 变体拼成字符串。
 * 只用于「全局同形」比较，不参与任何棋力计算；碰撞概率按双哈希计可忽略。
 */
export function positionKey(board, size) {
  let h1 = (2166136261 ^ size) >>> 0;
  let h2 = (2246822519 ^ (size * 31)) >>> 0;
  for (let i = 0; i < board.length; i += 1) {
    const v = board[i];
    h1 ^= v + i;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 ^= (v << 4) ^ i;
    h2 = Math.imul(h2, 2246822519) >>> 0;
  }
  return `${h1}:${h2}`;
}

/* ---------------- 坐标记法 ---------------- */

/** 围棋列标跳过 I，避免与数字 1、字母 l 混淆 */
const LETTERS = 'ABCDEFGHJKLMNOPQRST';

export const columnLetter = (x) => LETTERS[x] || '';

/** 人类可读坐标：左下角为 A1，向上为行号。19 路天元是 K10。 */
export function pointName(size, x, y) {
  if (!inside(size, x, y)) return '';
  return `${columnLetter(x)}${size - y}`;
}

/** SGF 坐标：a..s，左上角为 aa，向下为行 */
export function sgfCoord(x, y) {
  return `${String.fromCharCode(97 + x)}${String.fromCharCode(97 + y)}`;
}

/** "K10" → { x, y }；非法返回 null */
export function parsePoint(size, name) {
  const text = String(name || '').trim().toUpperCase();
  const m = /^([A-HJ-T])(\d{1,2})$/.exec(text);
  if (!m) return null;
  const x = LETTERS.indexOf(m[1]);
  const y = size - Number(m[2]);
  if (x < 0 || x >= size || !inside(size, x, y)) return null;
  return { x, y };
}

/* ---------------- 星位 ---------------- */

/**
 * 标准星位（含天元）：
 *   19 路 9 个（3/9/15 三线交点），13 路 5 个（3/9 + 天元），9 路 5 个（2/6 + 天元）
 */
export function starPoints(size) {
  const build = (edges, center) => {
    const out = [];
    for (const x of edges) for (const y of edges) out.push([x, y]);
    /* 19 路的天元本来就落在 3/9/15 的交点上，不能再补一次 */
    if (center !== null && !out.some(([x, y]) => x === center && y === center)) {
      out.push([center, center]);
    }
    return out;
  };
  if (size === 19) return build([3, 9, 15], 9);
  if (size === 13) return build([3, 9], 6);
  if (size === 9) return build([2, 6], 4);
  return [];
}

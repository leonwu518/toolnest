/**
 * 中国象棋规则引擎（纯函数，零依赖，浏览器与 node:test 共用）
 *
 * 坐标约定：
 *   x: 0-8（列，从左到右），y: 0-9（行，上到下）
 *   黑方在上（y 小），红方在下（y 大）。红先行。
 *   棋盘是一维数组，长度 90，index = y * 9 + x，null 表示空格。
 *
 * 棋子用单字符：大写=红，小写=黑
 *   K/k 帅将  A/a 仕士  B/b 相象  N/n 马  R/r 车  C/c 炮  P/p 兵卒
 *
 * 本文件只做规则判定，不碰 DOM、不做记谱、不管回合状态。
 * 所有走法（含蹩马腿、塞象眼、炮架、九宫、过河、飞将）都在这里实现。
 */

export const WIDTH = 9;
export const HEIGHT = 10;
export const SIZE = WIDTH * HEIGHT;
export const RED = 'red';
export const BLACK = 'black';

export const idx = (x, y) => y * WIDTH + x;
export const inBoard = (x, y) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
export const sideOf = (p) => {
  if (!p || !/^[A-Za-z]$/.test(p)) return null;
  return p === p.toUpperCase() ? RED : BLACK;
};
export const typeOf = (p) => (p && /^[A-Za-z]$/.test(p) ? p.toUpperCase() : null);
export const opposite = (s) => (s === RED ? BLACK : RED);

const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG1 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const DIAG2 = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
// [dx, dy, 马腿 dx, 马腿 dy]
const KNIGHT = [
  [1, 2, 0, 1], [1, -2, 0, -1], [-1, 2, 0, 1], [-1, -2, 0, -1],
  [2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0],
];

/** 标准初始局面。数组前 90 位，红帅在 (4,9)，黑将在 (4,0)。 */
export function createInitialBoard() {
  const b = new Array(SIZE).fill(null);
  const back = ['R', 'N', 'B', 'A', 'K', 'A', 'B', 'N', 'R'];
  for (let x = 0; x < WIDTH; x += 1) b[idx(x, 0)] = back[x].toLowerCase();
  b[idx(1, 2)] = 'c';
  b[idx(7, 2)] = 'c';
  for (const x of [0, 2, 4, 6, 8]) b[idx(x, 3)] = 'p';
  for (const x of [0, 2, 4, 6, 8]) b[idx(x, 6)] = 'P';
  b[idx(1, 7)] = 'C';
  b[idx(7, 7)] = 'C';
  for (let x = 0; x < WIDTH; x += 1) b[idx(x, 9)] = back[x];
  return b;
}

function inPalace(side, x, y) {
  if (x < 3 || x > 5) return false;
  return side === RED ? y >= 7 && y <= 9 : y >= 0 && y <= 2;
}

/** 是否已过河：红{y<=4}、黑{y>=5} 视为进入对方半场。 */
function crossedRiver(side, y) {
  return side === RED ? y <= 4 : y >= 5;
}

function makeMove(board, x, y, nx, ny) {
  return {
    from: { x, y },
    to: { x: nx, y: ny },
    piece: board[idx(x, y)],
    captured: board[idx(nx, ny)] || null,
  };
}

/**
 * 伪合法走法：只按棋子自身规则生成，不检查"走后自己是否被将"。
 * 返回 move 对象数组 { from, to, piece, captured }。
 */
export function pseudoLegalMoves(board, x, y) {
  const piece = board[idx(x, y)];
  if (!piece) return [];
  const side = sideOf(piece);
  const type = typeOf(piece);
  const moves = [];

  const push = (nx, ny) => {
    if (!inBoard(nx, ny)) return;
    const target = board[idx(nx, ny)];
    if (!target || sideOf(target) !== side) moves.push(makeMove(board, x, y, nx, ny));
  };
  const slide = (dx, dy) => {
    let nx = x + dx;
    let ny = y + dy;
    while (inBoard(nx, ny)) {
      const t = board[idx(nx, ny)];
      if (!t) moves.push(makeMove(board, x, y, nx, ny));
      else {
        if (sideOf(t) !== side) moves.push(makeMove(board, x, y, nx, ny));
        break;
      }
      nx += dx;
      ny += dy;
    }
  };

  switch (type) {
    case 'R': // 车：直线滑行，遇子停
      for (const [dx, dy] of DIRS4) slide(dx, dy);
      break;

    case 'C': // 炮：不吃子走法同车；吃子必须隔恰好一个炮架
      for (const [dx, dy] of DIRS4) {
        let nx = x + dx;
        let ny = y + dy;
        let jumped = false;
        while (inBoard(nx, ny)) {
          const t = board[idx(nx, ny)];
          if (!jumped) {
            if (!t) moves.push(makeMove(board, x, y, nx, ny));
            else jumped = true; // 找到炮架，之后只能吃子
          } else if (t) {
            if (sideOf(t) !== side) moves.push(makeMove(board, x, y, nx, ny));
            break;
          }
          nx += dx;
          ny += dy;
        }
      }
      break;

    case 'N': // 马：日字，蹩马腿
      for (const [dx, dy, lx, ly] of KNIGHT) {
        if (!inBoard(x + lx, y + ly)) continue;
        if (board[idx(x + lx, y + ly)]) continue; // 蹩马腿
        push(x + dx, y + dy);
      }
      break;

    case 'B': // 相/象：田字，塞象眼，不可过河
      for (const [dx, dy] of DIAG2) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBoard(nx, ny)) continue;
        if (crossedRiver(side, ny)) continue;
        if (board[idx(x + dx / 2, y + dy / 2)]) continue; // 塞象眼
        push(nx, ny);
      }
      break;

    case 'A': // 仕/士：九宫内斜走一步
      for (const [dx, dy] of DIAG1) {
        const nx = x + dx;
        const ny = y + dy;
        if (inPalace(side, nx, ny)) push(nx, ny);
      }
      break;

    case 'K': // 将/帅：九宫内直走一步，另可飞将
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx;
        const ny = y + dy;
        if (inPalace(side, nx, ny)) push(nx, ny);
      }
      {
        const enemyKing = findKing(board, opposite(side));
        if (enemyKing && enemyKing.x === x) {
          const lo = Math.min(y, enemyKing.y);
          const hi = Math.max(y, enemyKing.y);
          let clear = true;
          for (let yy = lo + 1; yy < hi; yy += 1) {
            if (board[idx(x, yy)]) { clear = false; break; }
          }
          if (clear) push(enemyKing.x, enemyKing.y); // 白脸将，中间无子可吃
        }
      }
      break;

    case 'P': { // 兵/卒：未过河只进，过河可进/横，永不后退
      const forward = side === RED ? -1 : 1;
      push(x, y + forward);
      if (crossedRiver(side, y)) {
        push(x - 1, y);
        push(x + 1, y);
      }
      break;
    }

    default:
      break;
  }
  return moves;
}

export function findKing(board, side) {
  const k = side === RED ? 'K' : 'k';
  const i = board.indexOf(k);
  if (i < 0) return null;
  return { x: i % WIDTH, y: Math.floor(i / WIDTH) };
}

/** 走一步，返回新棋盘（不修改入参）。 */
export function applyMove(board, move) {
  const nb = board.slice();
  nb[idx(move.from.x, move.from.y)] = null;
  nb[idx(move.to.x, move.to.y)] = move.piece;
  return nb;
}

/** 将帅是否照面（同列且中间无子）。照面是非法局面的标志。 */
export function generalsFacing(board) {
  const r = findKing(board, RED);
  const b = findKing(board, BLACK);
  if (!r || !b || r.x !== b.x) return false;
  const lo = Math.min(r.y, b.y);
  const hi = Math.max(r.y, b.y);
  for (let y = lo + 1; y < hi; y += 1) if (board[idx(r.x, y)]) return false;
  return true;
}

/** 某方是否被将军：对方存在任一伪合法走法能走到己方将帅位置。 */
export function isInCheck(board, side) {
  const king = findKing(board, side);
  if (!king) return true; // 没有将帅（异常局面）按被将处理
  const enemy = opposite(side);
  for (let i = 0; i < SIZE; i += 1) {
    const p = board[i];
    if (!p || sideOf(p) !== enemy) continue;
    const x = i % WIDTH;
    const y = Math.floor(i / WIDTH);
    for (const mv of pseudoLegalMoves(board, x, y)) {
      if (mv.to.x === king.x && mv.to.y === king.y) return true;
    }
  }
  return false;
}

/** 合法走法：走后不能自己被将，也不能造成将帅照面。 */
export function legalMoves(board, x, y) {
  const piece = board[idx(x, y)];
  if (!piece) return [];
  const side = sideOf(piece);
  return pseudoLegalMoves(board, x, y).filter((mv) => {
    const nb = applyMove(board, mv);
    if (isInCheck(nb, side)) return false;
    if (generalsFacing(nb)) return false;
    return true;
  });
}

export function allLegalMoves(board, side) {
  const out = [];
  for (let i = 0; i < SIZE; i += 1) {
    const p = board[i];
    if (!p || sideOf(p) !== side) continue;
    const x = i % WIDTH;
    const y = Math.floor(i / WIDTH);
    out.push(...legalMoves(board, x, y));
  }
  return out;
}

/**
 * 局面状态：ongoing / check / checkmate / stalemate
 * 象棋中困毙（无棋可走但未被将）同样判负，故与将死分列但都终局。
 */
export function gameStatus(board, sideToMove) {
  const hasMove = allLegalMoves(board, sideToMove).length > 0;
  const check = isInCheck(board, sideToMove);
  if (!hasMove) return check ? 'checkmate' : 'stalemate';
  return check ? 'check' : 'ongoing';
}

/** 从 10 行字符串（每行 9 字符，'.' 空）构造棋盘，便于测试摆局。 */
export function boardFromRows(rows) {
  if (rows.length !== HEIGHT) throw new Error('棋盘必须 10 行');
  const b = new Array(SIZE).fill(null);
  rows.forEach((row, y) => {
    if (row.length !== WIDTH) throw new Error(`第 ${y} 行必须 9 列`);
    for (let x = 0; x < WIDTH; x += 1) {
      b[idx(x, y)] = row[x] === '.' ? null : row[x];
    }
  });
  return b;
}

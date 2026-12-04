/**
 * 国际象棋规则内核（纯函数，无 DOM 依赖）
 *
 * 棋盘索引：0 = a8，7 = h8，56 = a1，63 = h1。
 *   row = index >> 3   // 0 是第 8 横线，7 是第 1 横线
 *   col = index & 7    // 0 是 a 列
 * 棋子用单个字母表示：大写白（P N B R Q K），小写黑（p n b r q k），空格用 null。
 *
 * 这一层只管「什么走得合法」：走法生成、将军判断、吃过路兵、王车易位、兵升变。
 * 对局流程（三次重复、五十回合、悔棋、PGN）在 game.js。
 */

export const WHITE = 'w';
export const BLACK = 'b';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = 'abcdefgh';

/** 升变可选棋子，顺序即 UI 里的展示顺序 */
export const PROMOTION_TYPES = ['q', 'r', 'b', 'n'];

const KNIGHT_STEPS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const KING_DIRS = [...ROOK_DIRS, ...BISHOP_DIRS];

export const rowOf = (i) => i >> 3;
export const fileOf = (i) => i & 7;
export const rankOf = (i) => 8 - (i >> 3);
export const onBoard = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;

export const colorOf = (piece) => {
  if (!piece) return null;
  return piece === piece.toUpperCase() ? WHITE : BLACK;
};
export const typeOf = (piece) => (piece ? piece.toLowerCase() : null);
export const opposite = (color) => (color === WHITE ? BLACK : WHITE);

export function squareName(i) {
  if (!Number.isInteger(i) || i < 0 || i > 63) return '-';
  return FILES[fileOf(i)] + rankOf(i);
}

export function squareIndex(name) {
  if (typeof name !== 'string') return null;
  const m = /^([a-h])([1-8])$/.exec(name.trim());
  if (!m) return null;
  return (8 - Number(m[2])) * 8 + (m[1].charCodeAt(0) - 97);
}

/* ---------------- FEN ---------------- */

export function parseFEN(fen = START_FEN) {
  const parts = String(fen).trim().split(/\s+/);
  const placement = parts[0] || '';
  const board = new Array(64).fill(null);
  let i = 0;
  for (const ch of placement) {
    if (ch === '/' || ch === '-') continue;
    if (ch >= '1' && ch <= '8') { i += Number(ch); continue; }
    if (i < 64) board[i] = ch;
    i += 1;
  }
  const rights = parts[2] || '-';
  return {
    board,
    turn: parts[1] === 'b' ? BLACK : WHITE,
    castling: {
      K: rights.includes('K'),
      Q: rights.includes('Q'),
      k: rights.includes('k'),
      q: rights.includes('q'),
    },
    ep: parts[3] && parts[3] !== '-' ? squareIndex(parts[3]) : null,
    halfmove: Math.max(0, Number(parts[4]) || 0),
    fullmove: Math.max(1, Number(parts[5]) || 1),
  };
}

export function castlingString(castling) {
  const s = `${castling.K ? 'K' : ''}${castling.Q ? 'Q' : ''}`
    + `${castling.k ? 'k' : ''}${castling.q ? 'q' : ''}`;
  return s || '-';
}

export function toFEN(state) {
  const rows = [];
  for (let r = 0; r < 8; r += 1) {
    let row = '';
    let empty = 0;
    for (let c = 0; c < 8; c += 1) {
      const piece = state.board[r * 8 + c];
      if (!piece) { empty += 1; continue; }
      if (empty) { row += String(empty); empty = 0; }
      row += piece;
    }
    if (empty) row += String(empty);
    rows.push(row);
  }
  const ep = state.ep === null || state.ep === undefined ? '-' : squareName(state.ep);
  return `${rows.join('/')} ${state.turn} ${castlingString(state.castling)} ${ep} ${state.halfmove} ${state.fullmove}`;
}

export const boardToFEN = (board, extra = {}) => toFEN({
  board,
  turn: extra.turn || WHITE,
  castling: extra.castling || { K: false, Q: false, k: false, q: false },
  ep: extra.ep ?? null,
  halfmove: extra.halfmove ?? 0,
  fullmove: extra.fullmove ?? 1,
});

/**
 * 局面指纹：只保留「影响后续走法」的四项。
 * 吃过路兵的目标格只有在真能吃的时候才算局面不同，否则同一个局面会被误判成两个。
 */
export function positionKey(state) {
  const ep = state.ep !== null && state.ep !== undefined && canCaptureEP(state) ? squareName(state.ep) : '-';
  return `${state.turn}${castlingString(state.castling)}${ep}|${state.board.map((p) => p || '.').join('')}`;
}

/** 是否有己方兵真的能吃过路兵（只做伪合法判断，够用于局面指纹） */
function canCaptureEP(state) {
  const ep = state.ep;
  if (ep === null || ep === undefined) return false;
  const dir = state.turn === WHITE ? -1 : 1;
  const fromRow = rowOf(ep) - dir;
  for (const dc of [-1, 1]) {
    const col = fileOf(ep) + dc;
    if (!onBoard(fromRow, col)) continue;
    const piece = state.board[fromRow * 8 + col];
    if (piece && colorOf(piece) === state.turn && typeOf(piece) === 'p') return true;
  }
  return false;
}

/* ---------------- 攻击判断 ---------------- */

export function kingSquare(board, color) {
  const target = color === WHITE ? 'K' : 'k';
  for (let i = 0; i < 64; i += 1) if (board[i] === target) return i;
  return -1;
}

/** target 格是否被 byColor 一方攻击 */
export function isAttacked(board, target, byColor) {
  if (target < 0) return false;
  const row = rowOf(target);
  const col = fileOf(target);

  /* 兵：白兵向上吃（-1 行），所以攻击 target 的白兵在 target 的下一行 */
  const pawnRow = byColor === WHITE ? row + 1 : row - 1;
  const pawn = byColor === WHITE ? 'P' : 'p';
  for (const dc of [-1, 1]) {
    const c = col + dc;
    if (onBoard(pawnRow, c) && board[pawnRow * 8 + c] === pawn) return true;
  }

  const knight = byColor === WHITE ? 'N' : 'n';
  for (const [dr, dc] of KNIGHT_STEPS) {
    const r = row + dr;
    const c = col + dc;
    if (onBoard(r, c) && board[r * 8 + c] === knight) return true;
  }

  const king = byColor === WHITE ? 'K' : 'k';
  for (const [dr, dc] of KING_DIRS) {
    const r = row + dr;
    const c = col + dc;
    if (onBoard(r, c) && board[r * 8 + c] === king) return true;
  }

  const rook = byColor === WHITE ? 'R' : 'r';
  const queen = byColor === WHITE ? 'Q' : 'q';
  const bishop = byColor === WHITE ? 'B' : 'b';

  for (const [dr, dc] of ROOK_DIRS) {
    let r = row + dr;
    let c = col + dc;
    while (onBoard(r, c)) {
      const piece = board[r * 8 + c];
      if (piece) {
        if (piece === rook || piece === queen) return true;
        break;
      }
      r += dr; c += dc;
    }
  }
  for (const [dr, dc] of BISHOP_DIRS) {
    let r = row + dr;
    let c = col + dc;
    while (onBoard(r, c)) {
      const piece = board[r * 8 + c];
      if (piece) {
        if (piece === bishop || piece === queen) return true;
        break;
      }
      r += dr; c += dc;
    }
  }
  return false;
}

export function inCheck(state, color = state.turn) {
  return isAttacked(state.board, kingSquare(state.board, color), opposite(color));
}

/* ---------------- 走法生成 ---------------- */

/**
 * 生成走法。默认只返回合法着法（走完之后自己的王不被攻击）。
 * legal:false 用于测试与调试，会包含「送王」的伪合法着法。
 */
export function generateMoves(state, { legal = true } = {}) {
  const moves = [];
  const board = state.board;
  const color = state.turn;
  const enemy = opposite(color);

  const push = (from, to, extra = {}) => {
    const captured = extra.captured !== undefined ? extra.captured : (board[to] || null);
    moves.push({
      from,
      to,
      piece: board[from],
      color,
      captured: captured || null,
      capturedSquare: captured ? (extra.capturedSquare ?? to) : null,
      promotion: extra.promotion || null,
      castle: extra.castle || null,
      enPassant: Boolean(extra.enPassant),
    });
  };

  for (let from = 0; from < 64; from += 1) {
    const piece = board[from];
    if (!piece || colorOf(piece) !== color) continue;
    const type = typeOf(piece);
    const row = rowOf(from);
    const col = fileOf(from);

    if (type === 'p') {
      const dir = color === WHITE ? -1 : 1;
      const startRow = color === WHITE ? 6 : 1;
      const promoRow = color === WHITE ? 0 : 7;
      const oneRow = row + dir;

      const addPawn = (to, extra) => {
        if (rowOf(to) === promoRow) {
          for (const promotion of PROMOTION_TYPES) push(from, to, { ...extra, promotion });
        } else {
          push(from, to, extra);
        }
      };

      if (onBoard(oneRow, col) && !board[oneRow * 8 + col]) {
        addPawn(oneRow * 8 + col, {});
        const twoRow = row + dir * 2;
        if (row === startRow && !board[twoRow * 8 + col]) {
          push(from, twoRow * 8 + col, {});
        }
      }

      for (const dc of [-1, 1]) {
        const c = col + dc;
        if (!onBoard(oneRow, c)) continue;
        const to = oneRow * 8 + c;
        const target = board[to];
        if (target && colorOf(target) === enemy) {
          addPawn(to, {});
        } else if (!target && state.ep !== null && state.ep === to) {
          const capturedSquare = to - dir * 8;
          push(from, to, {
            captured: board[capturedSquare],
            capturedSquare,
            enPassant: true,
          });
        }
      }
      continue;
    }

    if (type === 'n' || type === 'k') {
      const steps = type === 'n' ? KNIGHT_STEPS : KING_DIRS;
      for (const [dr, dc] of steps) {
        const r = row + dr;
        const c = col + dc;
        if (!onBoard(r, c)) continue;
        const to = r * 8 + c;
        const target = board[to];
        if (target && colorOf(target) === color) continue;
        push(from, to, {});
      }
      if (type === 'k') addCastling(state, moves, from, row, col);
      continue;
    }

    const dirs = type === 'r' ? ROOK_DIRS : type === 'b' ? BISHOP_DIRS : KING_DIRS;
    for (const [dr, dc] of dirs) {
      let r = row + dr;
      let c = col + dc;
      while (onBoard(r, c)) {
        const to = r * 8 + c;
        const target = board[to];
        if (target) {
          if (colorOf(target) === enemy) push(from, to, {});
          break;
        }
        push(from, to, {});
        r += dr; c += dc;
      }
    }
  }

  if (!legal) return moves;
  return moves.filter((move) => !leavesKingExposed(state, move));
}

function addCastling(state, moves, from, row, col) {
  const home = state.turn === WHITE ? 60 : 4;
  if (from !== home) return;
  const board = state.board;
  const color = state.turn;
  const enemy = opposite(color);
  const rights = state.castling;
  const kingSide = color === WHITE ? rights.K : rights.k;
  const queenSide = color === WHITE ? rights.Q : rights.q;
  const rook = color === WHITE ? 'R' : 'r';

  /* 王正在被攻击时不能易位；穿过的格子也不能被攻击 */
  if (isAttacked(board, home, enemy)) return;

  if (kingSide && board[home + 3] === rook
    && !board[home + 1] && !board[home + 2]
    && !isAttacked(board, home + 1, enemy) && !isAttacked(board, home + 2, enemy)) {
    moves.push({
      from,
      to: home + 2,
      piece: board[from],
      color,
      captured: null,
      capturedSquare: null,
      promotion: null,
      castle: 'k',
      enPassant: false,
    });
  }

  if (queenSide && board[home - 4] === rook
    && !board[home - 1] && !board[home - 2] && !board[home - 3]
    && !isAttacked(board, home - 1, enemy) && !isAttacked(board, home - 2, enemy)) {
    moves.push({
      from,
      to: home - 2,
      piece: board[from],
      color,
      captured: null,
      capturedSquare: null,
      promotion: null,
      castle: 'q',
      enPassant: false,
    });
  }
}

/** 走完之后自己的王是否被攻击 */
export function leavesKingExposed(state, move) {
  const board = applyToBoard(state.board, move);
  return isAttacked(board, kingSquare(board, move.color), opposite(move.color));
}

/** 只动棋盘，不处理易位权、回合、计步 */
export function applyToBoard(board, move) {
  const next = board.slice();
  const dir = move.color === WHITE ? -1 : 1;
  next[move.from] = null;
  if (move.enPassant) next[move.to - dir * 8] = null;
  if (move.promotion) {
    next[move.to] = move.color === WHITE ? move.promotion.toUpperCase() : move.promotion;
  } else {
    next[move.to] = move.piece;
  }
  if (move.castle === 'k') {
    next[move.to + 1] = null;
    next[move.to - 1] = move.color === WHITE ? 'R' : 'r';
  } else if (move.castle === 'q') {
    next[move.to - 2] = null;
    next[move.to + 1] = move.color === WHITE ? 'R' : 'r';
  }
  return next;
}

const HOME_SQUARES = { 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };

function updateCastling(castling, move) {
  const next = { ...castling };
  if (typeOf(move.piece) === 'k') {
    if (move.color === WHITE) { next.K = false; next.Q = false; } else { next.k = false; next.q = false; }
  }
  /* 车离开原位，或者原位上的车被吃，都要消掉对应的易位权 */
  for (const square of [move.from, move.to]) {
    const right = HOME_SQUARES[square];
    if (right) next[right] = false;
  }
  return next;
}

/** 落子，返回新的局面（不校验合法性） */
export function applyMove(state, move) {
  const board = applyToBoard(state.board, move);
  const isPawn = typeOf(move.piece) === 'p';
  const ep = isPawn && Math.abs(move.to - move.from) === 16
    ? (move.from + move.to) / 2
    : null;

  return {
    board,
    turn: opposite(state.turn),
    castling: updateCastling(state.castling, move),
    ep,
    halfmove: isPawn || move.captured ? 0 : state.halfmove + 1,
    fullmove: state.turn === BLACK ? state.fullmove + 1 : state.fullmove,
  };
}

/** 某个格子上的棋子的合法着法 */
export function movesFrom(state, from) {
  return generateMoves(state).filter((move) => move.from === from);
}

/** 调试 / 测试用：统计叶子节点数，用来验证走法生成是否完整 */
export function perft(state, depth) {
  if (depth <= 0) return 1;
  const moves = generateMoves(state);
  if (depth === 1) return moves.length;
  let total = 0;
  for (const move of moves) total += perft(applyMove(state, move), depth - 1);
  return total;
}

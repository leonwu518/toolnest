/**
 * 五子棋对局状态机（纯函数，不可变）
 *
 * 每一步都返回新状态，旧状态保持可用——悔棋因此只是「扔掉最后一步」，
 * 不需要回滚棋盘，测试里也能直接对比前后快照。
 */

import {
  BLACK, WHITE, EMPTY, SIZE, createBoard, idx, inside, isFull, checkWinAt, pointName,
} from './rules.js';

/**
 * @param {number} first 先手方，默认黑
 */
export function createGame(first = BLACK) {
  return {
    board: createBoard(),
    turn: first === WHITE ? WHITE : BLACK,
    first: first === WHITE ? WHITE : BLACK,
    moves: [],
    result: null,
    lastMove: null,
  };
}

/**
 * 落子。非法（越界、已占用、对局已结束）返回 null，由调用方提示。
 */
export function playMove(game, x, y) {
  if (!game || game.result) return null;
  if (!inside(x, y)) return null;
  if (game.board[idx(x, y)] !== EMPTY) return null;

  const color = game.turn;
  const board = game.board.slice();
  board[idx(x, y)] = color;

  const win = checkWinAt(board, x, y, color);
  let result = null;
  if (win) {
    result = { winner: color, reason: 'five', line: win.cells };
  } else if (isFull(board)) {
    result = { winner: EMPTY, reason: 'draw', line: null };
  }

  return {
    ...game,
    board,
    turn: color === BLACK ? WHITE : BLACK,
    moves: [...game.moves, { x, y, color, name: pointName(x, y) }],
    result,
    lastMove: { x, y, color },
  };
}

/** 悔一步；空棋局返回 null */
export function undo(game) {
  if (!game || game.moves.length === 0) return null;
  const moves = game.moves.slice(0, -1);
  const last = game.moves[game.moves.length - 1];
  const board = game.board.slice();
  board[idx(last.x, last.y)] = EMPTY;

  return {
    ...game,
    board,
    turn: last.color,
    moves,
    result: null,
    lastMove: moves.length ? { x: moves[moves.length - 1].x, y: moves[moves.length - 1].y, color: moves[moves.length - 1].color } : null,
  };
}

/** 悔到某一方该走为止（人机模式一次撤回「电脑 + 自己」两步） */
export function undoToSide(game, color) {
  let g = game;
  let guard = 0;
  while (g && g.turn !== color && g.moves.length > 0 && guard < 4) {
    const next = undo(g);
    if (!next) break;
    g = next;
    guard += 1;
  }
  return g;
}

export function restart(first = BLACK) {
  return createGame(first);
}

/** 交换先手：重开一局，由另一方先行 */
export function swapFirst(game) {
  const nextFirst = game.first === BLACK ? WHITE : BLACK;
  return createGame(nextFirst);
}

/** 当前局面是否轮到某一方且未结束 */
export function isTurn(game, color) {
  return !game.result && game.turn === color;
}

/** 合法落点（五子棋除占用外无限制），用于测试与提示 */
export function legalMoves(game) {
  const out = [];
  if (!game || game.result) return out;
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (game.board[idx(x, y)] === EMPTY) out.push([x, y]);
    }
  }
  return out;
}

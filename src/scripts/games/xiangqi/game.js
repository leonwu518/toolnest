/**
 * 对局状态机（本地双人）
 *
 * 只负责：回合切换、落子、悔棋、重开、交换先手、胜负状态、棋谱记录。
 * 规则判定全部委托 rules.js，记谱委托 notation.js。
 * 纯数据、可序列化，UI 层只是它的一个视图。
 */

import {
  RED, BLACK, opposite, idx, createInitialBoard, legalMoves, applyMove, gameStatus,
} from './rules.js';
import { formatMove, formatMoveCoord, serializePosition } from './notation.js';

/** 新建一局。first 指定先手方，默认红先。 */
export function createGame(first = RED) {
  return {
    board: createInitialBoard(),
    turn: first,
    first,
    status: 'ongoing', // ongoing / check / checkmate / stalemate
    moves: [], // { piece, captured, from, to, san, coord, by, statusAfter }
    result: null, // { winner, reason } 或 null
  };
}

/** 某枚棋子从 from 走到 to 的合法走法列表（供 UI 高亮落点） */
export function movesFrom(game, x, y) {
  if (!game || game.result) return [];
  const piece = game.board[idx(x, y)];
  if (!piece) return [];
  return legalMoves(game.board, x, y);
}

/**
 * 落子。非法走法返回 null，不改变原对象。
 * 合法时返回新 game（不可变更新）。
 */
export function playMove(game, from, to) {
  if (!game || game.result) return null;
  const legal = movesFrom(game, from.x, from.y);
  const chosen = legal.find((m) => m.to.x === to.x && m.to.y === to.y);
  if (!chosen) return null;

  const by = game.turn;
  const board = applyMove(game.board, chosen);
  const nextTurn = opposite(by);
  const status = gameStatus(board, nextTurn);
  const entry = {
    piece: chosen.piece,
    captured: chosen.captured,
    from: { ...from },
    to: { ...to },
    san: formatMove(game.board, chosen),
    coord: formatMoveCoord(chosen),
    by,
    statusAfter: status,
  };

  let result = null;
  if (status === 'checkmate') result = { winner: by, reason: 'checkmate' };
  else if (status === 'stalemate') result = { winner: by, reason: 'stalemate' };

  return {
    ...game,
    board,
    turn: nextTurn,
    status,
    moves: [...game.moves, entry],
    result,
  };
}

/** 悔棋：撤销上一步（本地双人，撤销的是刚走完那一手），回到对方回合。 */
export function undo(game) {
  if (!game || game.moves.length === 0) return game;
  const moves = game.moves.slice(0, -1);
  const board = createInitialBoard();
  let turn = game.first;
  let status = 'ongoing';
  let result = null;
  for (const mv of moves) {
    const piece = board[idx(mv.from.x, mv.from.y)];
    board[idx(mv.from.x, mv.from.y)] = null;
    board[idx(mv.to.x, mv.to.y)] = piece;
    turn = opposite(turn);
    status = mv.statusAfter;
  }
  // 撤销后重新判定：末步的 statusAfter 是"当时对方"的状态，需重新计算
  status = gameStatus(board, turn);
  return { ...game, board, turn, status, moves, result };
}

/** 重新开始。可指定先手，默认沿用本局先手。 */
export function restart(game, first = null) {
  return createGame(first || (game && game.first) || RED);
}

/** 交换先手：以对方为先手重开一局。 */
export function swapFirst(game) {
  return createGame(opposite((game && game.first) || RED));
}

/** 当前局面序列化，供"复制局面"使用 */
export function currentPosition(game) {
  return serializePosition(game.board, game.turn);
}

/** 完整棋谱文本：每步编号 + 中文记法 */
export function notationText(game) {
  if (!game || game.moves.length === 0) return '';
  return game.moves
    .map((mv, i) => `${i + 1}. ${mv.san}`)
    .join('\n');
}

export { RED, BLACK };

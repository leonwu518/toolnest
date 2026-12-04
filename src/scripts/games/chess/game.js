/**
 * 对局流程：落子、终局判定、悔棋、认输、PGN
 *
 * 局面对象是不可变的：applyMove 每次都返回新对象，
 * 所以悔棋只要把 history 里的上一手整盘取回来即可，
 * 不需要反向解棋，也不会出现「撤了一半」的中间态。
 */

import {
  WHITE, BLACK, START_FEN, parseFEN, applyMove, generateMoves,
  inCheck, opposite, positionKey, typeOf, colorOf,
} from './rules.js';
import { toSAN, toPGN } from './notation.js';

export function createGame({ fen = START_FEN } = {}) {
  const position = parseFEN(fen);
  return {
    ...position,
    startFen: fen,
    startTurn: position.turn,
    startFullmove: position.fullmove,
    moves: [],
    keys: [positionKey(position)],
    result: null,
    history: [],
  };
}

export const movesFromSquare = (game, from) => generateMoves(game)
  .filter((move) => move.from === from);

/**
 * 落子。
 * 升变需要显式指定棋子：同一着可能对应 q/r/b/n 四个对象，
 * 不指定时返回 reason:'promotion'，由界面弹出选择框。
 */
export function playMove(game, from, to, promotion = null) {
  if (game.result) return { ok: false, reason: 'finished' };

  const candidates = generateMoves(game).filter((m) => m.from === from && m.to === to);
  if (!candidates.length) return { ok: false, reason: 'illegal' };

  let move = candidates[0];
  if (candidates.length > 1) {
    if (!promotion) {
      return { ok: false, reason: 'promotion', options: candidates.map((m) => m.promotion) };
    }
    move = candidates.find((m) => m.promotion === promotion);
    if (!move) return { ok: false, reason: 'illegal' };
  }

  const san = toSAN(game, move);
  const next = applyMove(game, move);
  const keys = [...game.keys, positionKey(next)];
  const moves = [...game.moves, { ...move, san }];
  const result = detectResult(next, keys);

  const updated = {
    ...next,
    startFen: game.startFen,
    startTurn: game.startTurn,
    startFullmove: game.startFullmove,
    moves,
    keys,
    result,
    history: [...game.history, game],
  };
  return { ok: true, game: updated, move: moves[moves.length - 1] };
}

/** 终局判定：将死 / 逼和优先，其余和棋条件依次检查 */
export function detectResult(position, keys = []) {
  const moves = generateMoves(position);
  if (!moves.length) {
    if (inCheck(position, position.turn)) {
      return { winner: opposite(position.turn), reason: 'checkmate' };
    }
    return { winner: null, reason: 'stalemate' };
  }
  if (position.halfmove >= 100) return { winner: null, reason: 'fifty' };
  if (isInsufficientMaterial(position.board)) return { winner: null, reason: 'material' };
  if (keys.length) {
    const key = keys[keys.length - 1];
    let seen = 0;
    for (const k of keys) if (k === key) seen += 1;
    if (seen >= 3) return { winner: null, reason: 'repetition' };
  }
  return null;
}

/** 双方都没有足够的子可以杀王：王对王、王单马、王单象、同色格双方单象 */
export function isInsufficientMaterial(board) {
  const rest = [];
  for (let i = 0; i < 64; i += 1) {
    const piece = board[i];
    if (!piece) continue;
    const type = typeOf(piece);
    if (type === 'k') continue;
    rest.push({ type, color: colorOf(piece), light: ((i >> 3) + (i & 7)) % 2 === 0 });
  }
  if (rest.length === 0) return true;
  if (rest.length === 1) return rest[0].type === 'b' || rest[0].type === 'n';
  if (rest.length === 2) {
    const [a, b] = rest;
    return a.type === 'b' && b.type === 'b'
      && a.color !== b.color
      && a.light === b.light;
  }
  return false;
}

export function undo(game) {
  if (!game.history.length) return null;
  return game.history[game.history.length - 1];
}

export function resign(game, color = game.turn) {
  if (game.result) return null;
  return { ...game, result: { winner: opposite(color), reason: 'resign' } };
}

export const gamePGN = (game, options) => toPGN(game, options);

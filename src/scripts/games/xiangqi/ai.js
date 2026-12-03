/**
 * 中国象棋人机引擎
 *
 * 纯逻辑、零依赖，可在浏览器与 node:test 中共用。
 * 不是随机走棋：negamax + alpha-beta 剪枝 + 迭代加深 + 静态搜索，
 * 评估由子力价值与位置分构成，被将死/困毙给极值分。
 *
 * 说明：搜索内部使用伪合法走法（不逐一验证"走后是否被将"），
 * 因为一旦走成被将局面，对方下一手可直接吃将并得到将死分，
 * 搜索自然会排除这类着法。这比每个节点都做一次全盘将军检测快得多，
 * 也天然覆盖飞将（将帅照面）。
 */

import {
  WIDTH, HEIGHT, SIZE, RED, BLACK, sideOf, typeOf, pseudoLegalMoves,
} from './rules.js';

const MATE = 100000;
const INF = 1 << 30;

const VALUE = { K: 100000, R: 900, C: 450, N: 400, B: 200, A: 200, P: 100 };

/** 位置分：cy 为"离己方底线的行数"，越大表示越深入敌方。 */
function positionBonus(type, side, x, y) {
  const cy = side === RED ? HEIGHT - 1 - y : y;
  const cx = Math.abs(x - 4);
  switch (type) {
    case 'P':
      return cy * 7 + (cy >= 5 ? 26 : 0) + (4 - cx) * 2;
    case 'N':
      return (4 - cx) * 5 + Math.min(cy, 6) * 2;
    case 'R':
      return (4 - cx) * 2 + cy;
    case 'C':
      return (4 - cx) * 3 + (cy >= 4 ? 6 : 0);
    case 'B':
      return (4 - cx) * 2;
    case 'A':
      return (4 - cx) * 1;
    case 'K':
      return (4 - cx) * 4 - Math.abs(cy - 0) * 2;
    default:
      return 0;
  }
}

/** 从 side 视角评估当前局面（正数对 side 有利）。 */
export function evaluate(board, side) {
  let score = 0;
  for (let i = 0; i < SIZE; i += 1) {
    const p = board[i];
    if (!p) continue;
    const s = sideOf(p);
    const t = typeOf(p);
    if (!t) continue;
    const x = i % WIDTH;
    const y = (i / WIDTH) | 0;
    const v = VALUE[t] + positionBonus(t, s, x, y);
    score += s === side ? v : -v;
  }
  return score;
}

const hasKing = (board, side) => board.includes(side === RED ? 'K' : 'k');
const other = (side) => (side === RED ? BLACK : RED);
const toIndex = (p) => p.y * WIDTH + p.x;

/** 生成某方全部伪合法走法（含吃子）。 */
function genMoves(board, side) {
  const out = [];
  for (let i = 0; i < SIZE; i += 1) {
    const p = board[i];
    if (!p || sideOf(p) !== side) continue;
    const x = i % WIDTH;
    const y = (i / WIDTH) | 0;
    const list = pseudoLegalMoves(board, x, y);
    for (let k = 0; k < list.length; k += 1) out.push(list[k]);
  }
  return out;
}

function genCaptures(board, side, out) {
  for (let i = 0; i < SIZE; i += 1) {
    const p = board[i];
    if (!p || sideOf(p) !== side) continue;
    const x = i % WIDTH;
    const y = (i / WIDTH) | 0;
    const list = pseudoLegalMoves(board, x, y);
    for (let k = 0; k < list.length; k += 1) {
      if (list[k].captured) out.push(list[k]);
    }
  }
  return out;
}

function make(board, m) {
  board[toIndex(m.from)] = null;
  board[toIndex(m.to)] = m.piece;
}

function unmake(board, m) {
  board[toIndex(m.from)] = m.piece;
  board[toIndex(m.to)] = m.captured;
}

function moveScore(m) {
  if (!m.captured) return 0;
  return VALUE[typeOf(m.captured)] * 8 - VALUE[typeOf(m.piece)];
}

function order(moves) {
  moves.sort((a, b) => moveScore(b) - moveScore(a));
}

function createSearcher(deadline) {
  let nodes = 0;
  let aborted = false;

  function checkTime() {
    nodes += 1;
    if ((nodes & 1023) === 0 && Date.now() > deadline) aborted = true;
  }

  function quiesce(board, side, alpha, beta, ply, qd) {
    checkTime();
    if (aborted) return 0;
    if (!hasKing(board, side)) return -MATE + ply;

    let best = evaluate(board, side);
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
    if (qd >= 5) return best;

    const caps = [];
    genCaptures(board, side, caps);
    order(caps);

    for (let i = 0; i < caps.length; i += 1) {
      const m = caps[i];
      make(board, m);
      const score = -quiesce(board, other(side), -beta, -alpha, ply + 1, qd + 1);
      unmake(board, m);
      if (aborted) return 0;
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  function negamax(board, side, depth, alpha, beta, ply) {
    checkTime();
    if (aborted) return 0;
    if (!hasKing(board, side)) return -MATE + ply;

    const moves = genMoves(board, side);
    if (moves.length === 0) return -MATE + ply; // 将死或困毙均判负
    if (depth <= 0) return quiesce(board, side, alpha, beta, ply, 0);

    order(moves);
    let best = -INF;
    for (let i = 0; i < moves.length; i += 1) {
      const m = moves[i];
      make(board, m);
      const score = -negamax(board, other(side), depth - 1, -beta, -alpha, ply + 1);
      unmake(board, m);
      if (aborted) return 0;
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** 根节点：返回每个着法的分数，便于难度扰动与随机选择。 */
  function root(board, side, depth) {
    const moves = genMoves(board, side);
    if (moves.length === 0) return { list: [], depth };
    order(moves);
    const list = [];
    let alpha = -INF;
    for (let i = 0; i < moves.length; i += 1) {
      const m = moves[i];
      make(board, m);
      const score = -negamax(board, other(side), depth - 1, -INF, -alpha, 1);
      unmake(board, m);
      if (aborted) break;
      list.push({ move: m, score });
      if (score > alpha) alpha = score;
    }
    return { list, depth };
  }

  return { root, stats: () => ({ nodes, aborted }) };
}

export const LEVELS = {
  easy: { depth: 2, timeMs: 300, jitter: 90, topN: 4 },
  normal: { depth: 3, timeMs: 800, jitter: 18, topN: 2 },
  hard: { depth: 4, timeMs: 1000, jitter: 0, topN: 1 },
};

/**
 * 选出一步棋。
 * @param {Array} board 当前棋盘（不会被修改）
 * @param {'red'|'black'} side 走子方
 * @param {{level?: 'easy'|'normal'|'hard', timeMs?: number, random?: () => number}} opts
 * @returns {{move: object, score: number, depth: number, nodes: number, ms: number}|null}
 */
export function chooseMove(board, side, opts = {}) {
  const cfg = LEVELS[opts.level] || LEVELS.normal;
  const random = opts.random || Math.random;
  const timeMs = opts.timeMs || cfg.timeMs;
  const start = Date.now();
  const deadline = start + timeMs;

  const work = board.slice();
  const searcher = createSearcher(deadline);

  let best = null;
  let reached = 0;
  // 迭代加深：每层保留完整结果，超时就用上一层
  for (let d = 1; d <= cfg.depth; d += 1) {
    const result = searcher.root(work, side, d);
    if (result.list.length === 0) break;
    if (searcher.stats().aborted && reached > 0) break;
    best = result.list;
    reached = d;
    if (Date.now() > deadline) break;
  }
  if (!best || best.length === 0) return null;

  const ranked = best.slice().sort((a, b) => b.score - a.score);
  const top = ranked[0];
  let picked = top;
  if (cfg.topN > 1) {
    const pool = ranked.filter((r) => top.score - r.score <= cfg.jitter).slice(0, cfg.topN);
    picked = pool[Math.floor(random() * pool.length)] || top;
  }

  const stats = searcher.stats();
  return {
    move: picked.move,
    score: picked.score,
    depth: reached,
    nodes: stats.nodes,
    ms: Date.now() - start,
  };
}

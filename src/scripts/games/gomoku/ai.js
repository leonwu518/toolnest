/**
 * 五子棋 AI（纯函数，可跑在主线程或 Web Worker）
 *
 * 思路（不使用随机落子）：
 *  1. 候选点：只考虑已有棋子周围两格内的空点，按「进攻分 + 防守分」排序，
 *     这样搜索天然集中在有棋型的地方，而不是 225 个格子里乱猜。
 *  2. 棋型评分：统计每个空点落子后，包含它的所有「五格窗口」中己方棋子数量。
 *     窗口权重按 1/2/3/4/5 子递增，五连给极高权重，于是活四、冲四、活三自然分层。
 *  3. 搜索：negamax + alpha-beta 剪枝 + 迭代加深；命中五连直接返回必胜分，
 *     同层越早取胜分越高，AI 因此会优先「马上赢」而不是「晚点赢」。
 *  4. 难度只由搜索深度、分支宽度和时间预算决定，三档都是同一套逻辑。
 */

import {
  SIZE, EMPTY, BLACK, WHITE, DIRS, idx, inside, checkWinAt,
} from './rules.js';

export const WIN_SCORE = 20_000_000;

const OPP = { [BLACK]: WHITE, [WHITE]: BLACK };

/* 五格窗口：预先枚举一次，之后每次评分只做数组查表。 */
const WINDOWS = [];
const WINDOWS_BY_CELL = Array.from({ length: SIZE * SIZE }, () => []);

for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    for (const [dx, dy] of DIRS) {
      const ex = x + dx * 4;
      const ey = y + dy * 4;
      if (!inside(ex, ey)) continue;
      const cells = [];
      for (let k = 0; k < 5; k += 1) cells.push(idx(x + dx * k, y + dy * k));
      WINDOWS.push(cells);
      for (const ci of cells) WINDOWS_BY_CELL[ci].push(cells);
    }
  }
}

/* 落点评分：窗口内己方子数（含假设落下的这一子）→ 权重 */
const POINT_WEIGHT = [0, 3, 60, 900, 14000, WIN_SCORE];
/* 静态评估：窗口内成串子数 → 权重 */
const EVAL_WEIGHT = [0, 1, 14, 180, 2600, 400000];
const DEFENSE_BIAS = 1.12;

export const LEVELS = {
  easy: { depth: 2, branch: 6, timeMs: 260, nodes: 30000 },
  normal: { depth: 4, branch: 8, timeMs: 700, nodes: 220000 },
  hard: { depth: 6, branch: 10, timeMs: 1500, nodes: 600000 },
};

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * 假设在空点 i 落 color 子后的棋型分。
 * 窗口里只要出现对方棋子就作废，因此这个分数同时反映「能不能连」与「会不会被堵」。
 */
export function pointScore(board, i, color) {
  const wins = WINDOWS_BY_CELL[i];
  let total = 0;
  for (let w = 0; w < wins.length; w += 1) {
    const win = wins[w];
    let own = 0;
    let blocked = false;
    for (let k = 0; k < 5; k += 1) {
      const v = board[win[k]];
      if (v === EMPTY) continue;
      if (v === color) own += 1;
      else { blocked = true; break; }
    }
    if (!blocked) total += POINT_WEIGHT[own + 1];
  }
  return total;
}

/** 静态评估：正数表示轮到 turn 的一方占优 */
export function evaluate(board, turn) {
  let black = 0;
  let white = 0;
  for (let w = 0; w < WINDOWS.length; w += 1) {
    const win = WINDOWS[w];
    let b = 0;
    let wh = 0;
    for (let k = 0; k < 5; k += 1) {
      const v = board[win[k]];
      if (v === BLACK) b += 1;
      else if (v === WHITE) wh += 1;
    }
    if (b && wh) continue; // 双方都占的窗口不可能成五，忽略
    if (b) black += EVAL_WEIGHT[b];
    else if (wh) white += EVAL_WEIGHT[wh];
  }
  return turn === BLACK ? black - white * DEFENSE_BIAS : white - black * DEFENSE_BIAS;
}

/** 已有棋子周围两格内的空点；空盘返回天元 */
export function candidateList(board, radius = 2) {
  const has = [];
  let any = false;
  for (let i = 0; i < board.length; i += 1) {
    if (board[i] !== EMPTY) { any = true; break; }
  }
  if (!any) return [idx(7, 7)];

  const seen = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (board[idx(x, y)] === EMPTY) continue;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(SIZE - 1, x + radius);
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(SIZE - 1, y + radius);
      for (let ny = y0; ny <= y1; ny += 1) {
        for (let nx = x0; nx <= x1; nx += 1) {
          const ni = idx(nx, ny);
          if (board[ni] === EMPTY && !seen[ni]) { seen[ni] = 1; has.push(ni); }
        }
      }
    }
  }
  return has;
}

/**
 * 候选点排序：进攻 + 防守加权。
 * 返回 [{ i, x, y, attack, defense, score }]，按分数降序。
 */
export function rankCandidates(board, color, limit = 10) {
  const opp = OPP[color];
  const list = candidateList(board);
  const scored = [];
  for (let n = 0; n < list.length; n += 1) {
    const i = list[n];
    const attack = pointScore(board, i, color);
    const defense = pointScore(board, i, opp);
    scored.push({
      i,
      x: i % SIZE,
      y: (i / SIZE) | 0,
      attack,
      defense,
      score: attack + defense * 0.92,
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/** 某一方立刻成五的落点 */
function winningMove(board, color) {
  const list = rankCandidates(board, color, 40);
  for (const c of list) {
    board[c.i] = color;
    const win = checkWinAt(board, c.x, c.y, color);
    board[c.i] = EMPTY;
    if (win) return { ...c, cells: win.cells };
  }
  return null;
}

function negamax(board, turn, depth, alpha, beta, ctx) {
  ctx.nodes += 1;
  if ((ctx.nodes & 255) === 0 && now() > ctx.deadline) { ctx.aborted = true; }
  if (ctx.aborted) return evaluate(board, turn);
  if (ctx.nodes > ctx.maxNodes) { ctx.aborted = true; return evaluate(board, turn); }

  if (depth <= 0) return evaluate(board, turn);

  const opp = OPP[turn];
  const list = rankCandidates(board, turn, ctx.branch);
  if (list.length === 0) return 0; // 棋盘已满

  let best = -Infinity;
  for (let n = 0; n < list.length; n += 1) {
    const c = list[n];
    board[c.i] = turn;
    let value;
    if (checkWinAt(board, c.x, c.y, turn)) {
      value = WIN_SCORE - (ctx.rootDepth - depth);
    } else {
      value = -negamax(board, opp, depth - 1, -beta, -alpha, ctx);
    }
    board[c.i] = EMPTY;

    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break; // 剪枝
    if (ctx.aborted) break;
  }
  return best;
}

/**
 * 选一手棋。
 *
 * @param {Uint8Array|number[]} board 当前棋盘（不会被修改）
 * @param {number} color 本方颜色
 * @param {object} opts { level, timeMs, maxNodes }
 * @returns {{ move: {x:number,y:number}|null, score:number, depth:number, nodes:number, ms:number, reason:string }}
 */
export function chooseMove(board, color, opts = {}) {
  const t0 = now();
  const level = LEVELS[opts.level] ? opts.level : 'normal';
  const cfg = LEVELS[level];
  const timeMs = opts.timeMs ?? cfg.timeMs;
  const maxNodes = opts.maxNodes ?? cfg.nodes;

  const work = Uint8Array.from(board);
  const ctx = {
    nodes: 0,
    deadline: t0 + timeMs,
    maxNodes,
    branch: cfg.branch,
    aborted: false,
    rootDepth: cfg.depth,
  };

  // 空盘：天元
  const emptyBoard = work.every((v) => v === EMPTY);
  if (emptyBoard) {
    return { move: { x: 7, y: 7 }, score: 0, depth: 0, nodes: 0, ms: now() - t0, reason: 'center' };
  }

  // 1) 能赢就赢
  const win = winningMove(work, color);
  if (win) {
    return {
      move: { x: win.x, y: win.y },
      score: WIN_SCORE,
      depth: 1,
      nodes: ctx.nodes,
      ms: now() - t0,
      reason: 'win',
    };
  }

  // 2) 对手下一手能赢就必须堵（多路杀棋时堵分值最高的那一路）
  const threat = winningMove(work, OPP[color]);
  if (threat) {
    return {
      move: { x: threat.x, y: threat.y },
      score: -WIN_SCORE / 2,
      depth: 1,
      nodes: ctx.nodes,
      ms: now() - t0,
      reason: 'block',
    };
  }

  // 3) 迭代加深，保证超时也有可用结果
  const root = rankCandidates(work, color, cfg.branch);
  if (root.length === 0) {
    return { move: null, score: 0, depth: 0, nodes: 0, ms: now() - t0, reason: 'full' };
  }

  let best = root[0];
  let bestScore = -Infinity;
  let reached = 0;

  for (let depth = 2; depth <= cfg.depth; depth += 2) {
    let alpha = -Infinity;
    let localBest = null;
    let localScore = -Infinity;
    ctx.rootDepth = depth;

    for (let n = 0; n < root.length; n += 1) {
      const c = root[n];
      work[c.i] = color;
      const value = -negamax(work, OPP[color], depth - 1, -Infinity, -alpha, ctx);
      work[c.i] = EMPTY;

      if (value > localScore) { localScore = value; localBest = c; }
      if (value > alpha) alpha = value;
      if (ctx.aborted) break;
    }

    if (localBest && !ctx.aborted) {
      // 只在完整跑完一层时采用结果：被超时打断的一层可能只看了第一个候选点
      best = localBest;
      bestScore = localScore;
      reached = depth;
    } else if (localBest && bestScore === -Infinity) {
      best = localBest;
      bestScore = localScore;
      reached = depth;
    }
    if (ctx.aborted || bestScore >= WIN_SCORE / 2) break;
  }

  return {
    move: { x: best.x, y: best.y },
    score: bestScore,
    depth: reached,
    nodes: ctx.nodes,
    ms: now() - t0,
    reason: 'search',
  };
}

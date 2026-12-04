/**
 * 围棋对局状态机（纯函数，无 DOM）
 *
 * 阶段：
 *   playing  对弈中
 *   scoring  双方各停一手后的终局确认：可标记死子、双方确认
 *   finished 已结束（数目出结果，或一方认输）
 *
 * 所有操作都返回新对象，旧对象保持不变；悔棋靠每手前的快照回滚。
 * 这样 UI 不需要自己记录任何棋局数据，测试也可以直接比较两个状态。
 */

import {
  BLACK, WHITE, EMPTY, SIZES, KOMI, normalizeSize, normalizeRuleset,
  idx, inside, opponent, createBoard, collectGroup, analyzeMove, positionKey,
  pointName, sgfCoord,
} from './rules.js';
import { scorePosition } from './score.js';

export { BLACK, WHITE };

function snapshot(game) {
  return {
    board: game.board.slice(),
    turn: game.turn,
    captures: { ...game.captures },
    movesLen: game.moves.length,
    koPoint: game.koPoint,
    passes: game.passes,
    phase: game.phase,
    dead: [...game.dead],
    confirm: { ...game.confirm },
    result: game.result,
    lastMove: game.lastMove,
    keysLen: game.keys.length,
  };
}

/** 新建对局；size 非法回落 19 路，ruleset 非法回落中国规则 */
export function createGame(options = {}) {
  const size = normalizeSize(options.size);
  const ruleset = normalizeRuleset(options.ruleset);
  const komi = Number.isFinite(options.komi) ? options.komi : KOMI[ruleset];
  const board = createBoard(size);

  return {
    size,
    ruleset,
    komi,
    board,
    turn: BLACK,
    captures: { [BLACK]: 0, [WHITE]: 0 },
    moves: [],
    koPoint: -1,
    passes: 0,
    phase: 'playing',
    dead: new Set(),
    confirm: { [BLACK]: false, [WHITE]: false },
    result: null,
    lastMove: null,
    history: [],
    keys: [positionKey(board, size)],
  };
}

/**
 * 落子。成功返回 { ok:true, game, captured }；
 * 失败返回 { ok:false, reason }，reason 交给 UI 翻译成提示。
 */
export function playMove(game, x, y) {
  if (game.phase !== 'playing') return { ok: false, reason: 'phase' };

  const keys = game.ruleset === 'chinese' ? new Set(game.keys) : null;
  const analysis = analyzeMove(game.board, game.size, x, y, game.turn, {
    koPoint: game.koPoint,
    positionKeys: keys,
  });

  if (!analysis.ok) return { ok: false, reason: analysis.reason };

  const move = {
    number: game.moves.length + 1,
    color: game.turn,
    x,
    y,
    pass: false,
    captured: analysis.captured,
  };

  const next = {
    ...game,
    board: analysis.board,
    turn: opponent(game.turn),
    captures: {
      ...game.captures,
      [game.turn]: game.captures[game.turn] + analysis.captured.length,
    },
    moves: [...game.moves, move],
    koPoint: analysis.koPoint,
    passes: 0,
    phase: 'playing',
    dead: new Set(),
    confirm: { [BLACK]: false, [WHITE]: false },
    result: null,
    lastMove: move,
    history: [...game.history, snapshot(game)],
    keys: [...game.keys, positionKey(analysis.board, game.size)],
  };

  return { ok: true, game: next, captured: analysis.captured };
}

/**
 * 停一手。停一手不改变棋盘，所以不写入局面哈希；
 * 连续两次停一手进入终局确认（不是立刻结束）。
 */
export function passTurn(game) {
  if (game.phase !== 'playing') return { ok: false, reason: 'phase' };

  const move = {
    number: game.moves.length + 1,
    color: game.turn,
    x: null,
    y: null,
    pass: true,
    captured: [],
  };
  const passes = game.passes + 1;
  const enteredScoring = passes >= 2;

  const next = {
    ...game,
    turn: opponent(game.turn),
    passes,
    koPoint: -1,
    moves: [...game.moves, move],
    phase: enteredScoring ? 'scoring' : 'playing',
    dead: new Set(),
    confirm: { [BLACK]: false, [WHITE]: false },
    result: null,
    /* 停一手不移动最后一手的标记，棋盘上仍能看到上一颗子 */
    lastMove: game.lastMove,
    history: [...game.history, snapshot(game)],
    keys: game.keys.slice(),
  };

  return { ok: true, game: next, enteredScoring };
}

/**
 * 终局确认：把某一方对当前数目的确认记下来。
 * 双方都确认后才真正计算胜负；任何一方改死子标记都会清空两份确认。
 */
export function confirmScore(game, color) {
  if (game.phase !== 'scoring') return null;
  if (color !== BLACK && color !== WHITE) return null;

  const confirm = { ...game.confirm, [color]: true };
  if (!confirm[BLACK] || !confirm[WHITE]) return { ...game, confirm };

  const detail = scorePosition(game.board, game.size, {
    ruleset: game.ruleset,
    komi: game.komi,
    captures: game.captures,
    dead: game.dead,
  });

  return {
    ...game,
    confirm,
    phase: 'finished',
    result: { winner: detail.winner, reason: 'score', detail },
  };
}

/** 终局确认阶段点一颗子：整块同色棋子在「死/活」之间切换 */
export function toggleDead(game, x, y) {
  if (game.phase !== 'scoring') return null;
  if (!inside(game.size, x, y)) return null;

  const point = idx(game.size, x, y);
  if (game.board[point] === EMPTY) return null;

  const group = collectGroup(game.board, game.size, point);
  if (!group) return null;

  const allDead = group.stones.every((s) => game.dead.has(s));
  const dead = new Set(game.dead);
  for (const stone of group.stones) {
    if (allDead) dead.delete(stone);
    else dead.add(stone);
  }

  /* 改了死子，之前的两份确认就作废，必须重新确认 */
  return {
    ...game,
    dead,
    confirm: { [BLACK]: false, [WHITE]: false },
  };
}

/** 对数目有争议：回到对弈，继续下 */
export function resumePlay(game) {
  if (game.phase !== 'scoring') return null;
  return {
    ...game,
    phase: 'playing',
    passes: 0,
    dead: new Set(),
    confirm: { [BLACK]: false, [WHITE]: false },
    result: null,
  };
}

/** 认输：当前方认输，对方胜 */
export function resign(game, color) {
  if (game.phase === 'finished') return null;
  if (color !== BLACK && color !== WHITE) return null;
  return {
    ...game,
    phase: 'finished',
    koPoint: -1,
    result: { winner: opponent(color), reason: 'resign', detail: null },
  };
}

/** 悔棋：回到上一手之前（含跨阶段回滚） */
export function undo(game) {
  if (!game.history.length) return null;
  const last = game.history[game.history.length - 1];

  return {
    ...game,
    board: last.board,
    turn: last.turn,
    captures: { ...last.captures },
    moves: game.moves.slice(0, last.movesLen),
    koPoint: last.koPoint,
    passes: last.passes,
    phase: last.phase,
    dead: new Set(last.dead),
    confirm: { ...last.confirm },
    result: last.result,
    lastMove: last.lastMove,
    keys: game.keys.slice(0, last.keysLen),
    history: game.history.slice(0, -1),
  };
}

/** 当前（或已确认）的数目明细；对弈中也能调用，用于形势预览 */
export function previewScore(game) {
  if (game.result && game.result.reason === 'score' && game.result.detail) {
    return game.result.detail;
  }
  return scorePosition(game.board, game.size, {
    ruleset: game.ruleset,
    komi: game.komi,
    captures: game.captures,
    dead: game.dead,
  });
}

/** 一手的显示坐标；停一手返回空串，由 UI 补文案 */
export function moveLabel(game, move) {
  if (!move || move.pass) return '';
  return pointName(game.size, move.x, move.y);
}

/**
 * 导出 SGF（FF[4]）。悔棋后的历史严格对应当前棋子，不含被撤回的手数。
 * 认输用 RE[W+R] / RE[B+R]，数子结果用 RE[B+3.5]。
 */
export function toSGF(game) {
  const colorTag = (c) => (c === BLACK ? 'B' : 'W');
  const ru = game.ruleset === 'chinese' ? 'Chinese' : 'Japanese';

  let re = '';
  if (game.result) {
    const r = game.result;
    if (r.reason === 'resign') re = `RE[${colorTag(r.winner)}+R]`;
    else if (r.winner === 0) re = 'RE[0]';
    else re = `RE[${colorTag(r.winner)}+${r.detail ? r.detail.diff : 0}]`;
  }

  const head = `(;GM[1]FF[4]CA[UTF-8]AP[ToolWild:Go]SZ[${game.size}]KM[${game.komi}]RU[${ru}]${re}`;
  const body = game.moves.map((m) => {
    if (m.pass) return `;${colorTag(m.color)}[]`;
    return `;${colorTag(m.color)}[${sgfCoord(m.x, m.y)}]`;
  }).join('');

  return `${head}${body})`;
}

export const GO_SIZES = SIZES;

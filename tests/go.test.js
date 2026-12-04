import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SIZES, BLACK, WHITE, EMPTY, KOMI, idx, pointName, parsePoint, sgfCoord,
  createBoard, collectGroup, analyzeMove, positionKey, starPoints, neighbors,
} from '../src/scripts/games/go/rules.js';
import {
  createGame, playMove, passTurn, undo, resign, toggleDead, confirmScore,
  resumePlay, previewScore, toSGF,
} from '../src/scripts/games/go/game.js';
import { scorePosition } from '../src/scripts/games/go/score.js';

/** 按 [[x, y, color], ...] 摆一个局面；不校验合法性，专供规则测试 */
function boardWith(size, stones) {
  const b = createBoard(size);
  for (const [x, y, color] of stones) b[idx(size, x, y)] = color;
  return b;
}

/** 摆好局面并进入对局状态（轮次可指定） */
function gameWith(size, stones, { ruleset = 'chinese', turn = BLACK } = {}) {
  const g = createGame({ size, ruleset });
  const board = createBoard(size);
  for (const [x, y, color] of stones) board[idx(size, x, y)] = color;
  /* 直接把棋子摆上棋盘，哈希也要跟着换，否则全局同形判定会拿空盘当历史 */
  return { ...g, board, turn, keys: [positionKey(board, size)] };
}

const groupAt = (g, x, y) => collectGroup(g.board, g.size, idx(g.size, x, y));

/* ---------------- 基础 ---------------- */

test('默认 19 路、中国规则、黑先、贴 7.5 目', () => {
  const g = createGame();
  assert.equal(g.size, 19);
  assert.equal(g.board.length, 361);
  assert.equal(g.ruleset, 'chinese');
  assert.equal(g.komi, 7.5);
  assert.equal(g.turn, BLACK);
  assert.equal(g.phase, 'playing');
  assert.equal(g.moves.length, 0);
  assert.equal(g.result, null);
});

test('9 / 13 / 19 路棋盘尺寸与贴目', () => {
  for (const size of SIZES) {
    const cn = createGame({ size });
    assert.equal(cn.board.length, size * size);
    assert.equal(cn.komi, 7.5);
    const jp = createGame({ size, ruleset: 'japanese' });
    assert.equal(jp.komi, KOMI.japanese);
    assert.equal(jp.ruleset, 'japanese');
  }
  assert.equal(createGame({ size: 11 }).size, 19, '非法尺寸回落 19 路');
});

test('星位数量：9 路 5 个、13 路 5 个、19 路 9 个', () => {
  assert.equal(starPoints(9).length, 5);
  assert.equal(starPoints(13).length, 5);
  assert.equal(starPoints(19).length, 9);
  assert.ok(starPoints(19).some(([x, y]) => x === 9 && y === 9), '19 路有天元');
  assert.equal(starPoints(9).some(([x, y]) => x === 4 && y === 4), true);
});

test('坐标跳过 I，天元为 K10', () => {
  assert.equal(pointName(19, 0, 18), 'A1');
  assert.equal(pointName(9, 0, 0), 'A9');
  assert.equal(pointName(19, 9, 9), 'K10');
  assert.equal(pointName(19, 8, 9), 'J10');
  assert.equal(parsePoint(19, 'K10').x, 9);
  assert.equal(parsePoint(19, 'K10').y, 9);
  assert.equal(parsePoint(19, 'I10'), null, 'I 不是合法列标');
  assert.equal(sgfCoord(15, 3), 'pd');
});

test('边角的气数正确，斜角不算连接', () => {
  const b = boardWith(9, [[0, 0, BLACK]]);
  assert.equal(collectGroup(b, 9, 0).liberties.length, 2);
  const edge = boardWith(9, [[4, 0, BLACK]]);
  assert.equal(collectGroup(edge, 9, idx(9, 4, 0)).liberties.length, 3);
  const centre = boardWith(9, [[4, 4, BLACK]]);
  assert.equal(collectGroup(centre, 9, idx(9, 4, 4)).liberties.length, 4);

  const diagonal = boardWith(9, [[4, 4, BLACK], [5, 5, BLACK]]);
  assert.equal(collectGroup(diagonal, 9, idx(9, 4, 4)).stones.length, 1);
});

test('同色棋子连成一块，共享气', () => {
  const b = boardWith(9, [[4, 4, BLACK], [5, 4, BLACK], [5, 5, BLACK]]);
  const g = collectGroup(b, 9, idx(9, 4, 4));
  assert.equal(g.stones.length, 3);
  assert.equal(g.liberties.length, 7); // 3 颗直三连通块共 7 口气
});

test('邻点函数在角上不返回越界索引', () => {
  const ns = neighbors(9, 0);
  assert.deepEqual(ns.sort((a, b) => a - b), [1, 9]);
});

/* ---------------- 提子 ---------------- */

test('填掉最后一口气提掉单子，并计入提子数', () => {
  const g = gameWith(9, [
    [3, 4, BLACK], [5, 4, BLACK], [4, 3, BLACK],
    [4, 4, WHITE],
  ]);
  const res = playMove(g, 4, 5);
  assert.equal(res.ok, true);
  assert.equal(res.captured.length, 1);
  assert.equal(res.game.board[idx(9, 4, 4)], EMPTY);
  assert.equal(res.game.captures[BLACK], 1);
  assert.equal(res.game.turn, WHITE);
});

test('角上两颗子作为一块被提掉', () => {
  const g = gameWith(9, [
    [0, 1, BLACK], [2, 0, BLACK],
    [0, 0, WHITE], [1, 0, WHITE],
  ]);
  const res = playMove(g, 1, 1);
  assert.equal(res.ok, true);
  assert.equal(res.captured.length, 2);
  assert.equal(res.game.board[idx(9, 0, 0)], EMPTY);
  assert.equal(res.game.board[idx(9, 1, 0)], EMPTY);
  assert.equal(res.game.captures[BLACK], 2);
});

test('一手棋可以同时提掉两块互不相连的棋', () => {
  const g = gameWith(9, [
    [0, 0, WHITE], [2, 0, WHITE],
    [0, 1, BLACK], [2, 1, BLACK], [3, 0, BLACK],
  ]);
  const res = playMove(g, 1, 0);
  assert.equal(res.ok, true);
  assert.equal(res.captured.length, 2);
  assert.equal(res.game.board[idx(9, 0, 0)], EMPTY);
  assert.equal(res.game.board[idx(9, 2, 0)], EMPTY);
});

/* ---------------- 自杀 ---------------- */

test('禁止自杀：落子后自己无气', () => {
  const g = gameWith(9, [[0, 1, BLACK], [1, 0, BLACK]], { turn: WHITE });
  const res = playMove(g, 0, 0);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'suicide');
  assert.equal(g.board[idx(9, 0, 0)], EMPTY, '非法着法不得改棋盘');
});

test('多子自杀同样禁止', () => {
  /* 白棋 (0,0)(0,1) 只剩 (1,0) 一口气，白自己填进去 → 整块无气 */
  const b = boardWith(9, [
    [0, 0, WHITE], [0, 1, WHITE],
    [0, 2, BLACK], [1, 1, BLACK], [2, 0, BLACK],
  ]);
  const res = analyzeMove(b, 9, 1, 0, WHITE);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'suicide');
});

test('能提子时不算自杀（先提后判气）', () => {
  const g = gameWith(9, [
    [0, 1, BLACK], [2, 0, BLACK], [1, 1, BLACK],
    [0, 0, WHITE],
  ]);
  const res = playMove(g, 1, 0);
  assert.equal(res.ok, true, '提掉白子后黑棋在 0,0 有气');
  assert.equal(res.captured.length, 1);
});

test('占据已有棋子的交叉点被拒绝', () => {
  const g = gameWith(9, [[4, 4, BLACK]]);
  const res = playMove(g, 4, 4);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'occupied');
});

/* ---------------- 劫 ---------------- */

/** 标准单劫：黑在 (5,4) 提白 (4,4)，形成劫 */
const koStones = [
  [3, 4, BLACK], [4, 3, BLACK], [4, 5, BLACK],
  [4, 4, WHITE], [5, 3, WHITE], [5, 5, WHITE], [6, 4, WHITE],
];

test('提劫后标记禁着点，对方不能立即回提', () => {
  const g = gameWith(9, koStones);
  const res = playMove(g, 5, 4);
  assert.equal(res.ok, true);
  assert.equal(res.captured.length, 1);
  assert.equal(res.game.koPoint, idx(9, 4, 4), '被提点就是劫的禁着点');

  const recapture = playMove(res.game, 4, 4);
  assert.equal(recapture.ok, false);
  assert.equal(recapture.reason, 'ko');
});

test('停一手解除简单劫的禁令（日本规则）', () => {
  const g = gameWith(9, koStones, { ruleset: 'japanese' });
  const captured = playMove(g, 5, 4).game;
  const passed = passTurn(captured).game;
  assert.equal(passed.koPoint, -1);
  const recapture = playMove(passed, 4, 4);
  assert.equal(recapture.ok, true, '日本规则下停一手后可以回提');
});

test('中国规则启用全局同形：双方停一手后回提会造成重复局面', () => {
  const g = gameWith(9, koStones, { ruleset: 'chinese' });
  const captured = playMove(g, 5, 4).game;
  const whitePass = passTurn(captured).game;
  const blackPass = passTurn(whitePass).game;
  assert.equal(blackPass.phase, 'scoring');

  const resumed = resumePlay(blackPass);
  assert.equal(resumed.phase, 'playing');
  const recapture = playMove(resumed, 4, 4);
  assert.equal(recapture.ok, false);
  assert.equal(recapture.reason, 'superko');
});

test('全局同形：直接命中历史哈希也会拒绝', () => {
  const g = gameWith(9, koStones);
  const captured = playMove(g, 5, 4).game;
  const candidate = captured.board.slice();
  candidate[idx(9, 4, 4)] = WHITE;
  candidate[idx(9, 5, 4)] = EMPTY;
  const keys = new Set([positionKey(candidate, 9)]);
  const res = analyzeMove(captured.board, 9, 4, 4, WHITE, { positionKeys: keys });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'superko');
});

test('局面哈希对同一棋盘稳定，对落子敏感', () => {
  const a = boardWith(9, [[4, 4, BLACK]]);
  const b = boardWith(9, [[4, 4, BLACK]]);
  const c = boardWith(9, [[4, 4, WHITE]]);
  assert.equal(positionKey(a, 9), positionKey(b, 9));
  assert.notEqual(positionKey(a, 9), positionKey(c, 9));
});

/* ---------------- 围棋不是五子棋 ---------------- */

test('连成五子不结束对局，围棋没有连线胜负', () => {
  let g = createGame({ size: 9 });
  const blackMoves = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]];
  const whiteMoves = [[8, 8], [8, 7], [8, 6], [8, 5]];
  for (let i = 0; i < blackMoves.length; i += 1) {
    const bm = playMove(g, blackMoves[i][0], blackMoves[i][1]);
    assert.equal(bm.ok, true);
    g = bm.game;
    if (i < whiteMoves.length) {
      const wm = playMove(g, whiteMoves[i][0], whiteMoves[i][1]);
      assert.equal(wm.ok, true);
      g = wm.game;
    }
  }
  assert.equal(g.phase, 'playing');
  assert.equal(g.result, null);
  assert.equal(g.board[idx(9, 0, 0)], BLACK);
  assert.equal(g.board[idx(9, 4, 0)], BLACK);
});

/* ---------------- 停一手与终局确认 ---------------- */

test('双方各停一手进入终局确认，而不是立刻结束', () => {
  const first = passTurn(createGame({ size: 9 }));
  assert.equal(first.game.phase, 'playing');
  assert.equal(first.game.passes, 1);
  assert.equal(first.enteredScoring, false);

  const second = passTurn(first.game);
  assert.equal(second.enteredScoring, true);
  assert.equal(second.game.phase, 'scoring');
  assert.equal(second.game.result, null, '进入确认阶段时还没有结果');
});

test('单方确认不结算，双方确认后才出结果', () => {
  let g = passTurn(passTurn(createGame({ size: 9 })).game).game;
  g = confirmScore(g, WHITE);
  assert.equal(g.phase, 'scoring');
  assert.equal(g.result, null);

  g = confirmScore(g, BLACK);
  assert.equal(g.phase, 'finished');
  assert.equal(g.result.reason, 'score');
  assert.equal(g.result.winner, WHITE, '空盘只有贴目，白胜');
  assert.equal(g.result.detail.diff, 7.5);
});

test('改死子标记会清空双方的确认', () => {
  const g = passTurn(passTurn(createGame({ size: 9 })).game).game;
  const confirmed = confirmScore(g, BLACK);
  assert.equal(confirmed.confirm[BLACK], true);
  const toggled = toggleDead(confirmed, 4, 4);
  assert.equal(toggled, null, '空点不能标死子');

  const withStone = gameWith(9, [[0, 0, WHITE], [2, 4, BLACK]]);
  const scoring = { ...withStone, phase: 'scoring', passes: 2, confirm: { 1: true, 2: false } };
  const next = toggleDead(scoring, 0, 0);
  assert.equal(next.dead.has(idx(9, 0, 0)), true);
  assert.equal(next.confirm[BLACK], false, '改动死子后必须重新确认');
});

test('终局确认阶段可以继续对弈', () => {
  const scoring = passTurn(passTurn(createGame({ size: 9 })).game).game;
  const back = resumePlay(scoring);
  assert.equal(back.phase, 'playing');
  assert.equal(back.passes, 0);
  assert.equal(back.result, null);
});

test('认输：当前方认输，对方胜', () => {
  const g = createGame({ size: 9 });
  const next = resign(g, BLACK);
  assert.equal(next.phase, 'finished');
  assert.equal(next.result.reason, 'resign');
  assert.equal(next.result.winner, WHITE);
  assert.equal(next.result.detail, null);

  assert.equal(playMove(next, 0, 0).ok, false, '结束后不能落子');
});

/* ---------------- 悔棋 ---------------- */

test('悔棋恢复棋盘、提子数、轮次与劫', () => {
  const g = gameWith(9, [
    [3, 4, BLACK], [5, 4, BLACK], [4, 3, BLACK], [4, 4, WHITE],
  ]);
  const played = playMove(g, 4, 5).game;
  assert.equal(played.captures[BLACK], 1);

  const back = undo(played);
  assert.equal(back.board[idx(9, 4, 4)], WHITE, '被提的白子回到棋盘');
  assert.equal(back.captures[BLACK], 0);
  assert.equal(back.turn, BLACK);
  assert.equal(back.moves.length, 0);
  assert.equal(back.koPoint, -1);
});

test('悔棋可以退出终局确认与已结束状态', () => {
  const scoring = passTurn(passTurn(createGame({ size: 9 })).game).game;
  const back = undo(scoring);
  assert.equal(back.phase, 'playing');
  assert.equal(back.passes, 1);
  assert.equal(back.moves.length, 1);

  const finished = confirmScore(scoring, BLACK);
  const finished2 = confirmScore(finished, WHITE);
  assert.equal(finished2.phase, 'finished');
  const undone = undo(finished2);
  assert.equal(undone.phase, 'playing');
  assert.equal(undone.result, null);
});

test('空历史不能悔棋', () => {
  assert.equal(undo(createGame({ size: 9 })), null);
});

/* ---------------- 数目 ---------------- */

/**
 * 9 路终局样板：黑在第 2 列、白在第 6 列各砌一道墙。
 * 左边 2 列归黑（18 点），右边 2 列归白（18 点），中间 3 列贴着两色，是单官。
 */
const split = [
  ...Array.from({ length: 9 }, (_, y) => [2, y, BLACK]),
  ...Array.from({ length: 9 }, (_, y) => [6, y, WHITE]),
];

test('中国数子法：活子 + 围空，贴 7.5 目', () => {
  const s = scorePosition(boardWith(9, split), 9, { ruleset: 'chinese', komi: 7.5 });
  assert.equal(s.black.stones, 9);
  assert.equal(s.black.territory, 18);
  assert.equal(s.black.total, 27);
  assert.equal(s.white.stones, 9);
  assert.equal(s.white.territory, 18);
  assert.equal(s.white.total, 34.5); // 9 子 + 18 空 + 7.5
  assert.equal(s.neutral, 27);
  assert.equal(s.winner, WHITE);
  assert.equal(s.diff, 7.5);
});

test('日本数目法：围空 + 提子，活子不计分', () => {
  const s = scorePosition(boardWith(9, split), 9, { ruleset: 'japanese', komi: 6.5 });
  assert.equal(s.black.territory, 18);
  assert.equal(s.black.prisoners, 0);
  assert.equal(s.black.total, 18);
  assert.equal(s.white.total, 24.5); // 18 空 + 0 提 + 6.5
  assert.equal(s.diff, 6.5, '同样的棋盘，数目法差距比数子法少 1 目（贴目 6.5 vs 7.5）');
});

test('自己空里多填一子：数子法不亏，数目法白亏 1 目', () => {
  const board = boardWith(9, [...split, [0, 4, BLACK]]);
  const cn = scorePosition(board, 9, { ruleset: 'chinese', komi: 7.5 });
  const jp = scorePosition(board, 9, { ruleset: 'japanese', komi: 6.5 });

  assert.equal(cn.black.stones, 10);
  assert.equal(cn.black.territory, 17);
  assert.equal(cn.black.total, 27, '棋子 +1、空 -1，总分不变');

  assert.equal(jp.black.territory, 17);
  assert.equal(jp.black.total, 17, '活子不计分，白填一子净亏 1 目');
  assert.equal(jp.diff, 7.5);
});

test('标死子后：数子法把空点还给对方，数目法把死子算俘虏', () => {
  const board = boardWith(9, [
    ...split,
    [0, 0, WHITE], [0, 1, BLACK], [1, 0, BLACK],
  ]);
  const dead = new Set([idx(9, 0, 0)]);

  const plain = scorePosition(board, 9, { ruleset: 'chinese', komi: 7.5 });
  assert.equal(plain.black.stones, 11);
  assert.equal(plain.black.territory, 15, '角上的白子把黑空压掉 1 点');
  assert.equal(plain.black.total, 26);

  const cn = scorePosition(board, 9, { ruleset: 'chinese', komi: 7.5, dead });
  assert.equal(cn.black.stones, 11);
  assert.equal(cn.black.territory, 16);
  assert.equal(cn.black.total, 27);
  assert.equal(cn.white.stones, 9);
  assert.equal(cn.white.total, 34.5);
  assert.equal(cn.deadWhite, 1);

  const jpPlain = scorePosition(board, 9, { ruleset: 'japanese', komi: 6.5 });
  assert.equal(jpPlain.black.total, 15);

  const jp = scorePosition(board, 9, { ruleset: 'japanese', komi: 6.5, dead });
  assert.equal(jp.black.territory, 16);
  assert.equal(jp.black.prisoners, 1);
  assert.equal(jp.black.total, 17);
  assert.equal(jp.white.total, 24.5);
});

test('双方都贴着的空点算单官，不计分', () => {
  const s = scorePosition(boardWith(9, split), 9, { ruleset: 'chinese', komi: 7.5 });
  assert.equal(s.neutral, 27, '第 3—5 列共 27 个单官');
  assert.equal(s.black.territory, 18);
  assert.equal(s.white.territory, 18);
});

test('提子数在数目法里计入总分，在数子法里不计', () => {
  const board = boardWith(9, split);
  const captures = { 1: 4, 2: 2 };
  const cn = scorePosition(board, 9, { ruleset: 'chinese', captures, komi: 7.5 });
  const jp = scorePosition(board, 9, { ruleset: 'japanese', captures, komi: 6.5 });
  assert.equal(cn.black.total, 27);
  assert.equal(cn.white.total, 34.5);
  assert.equal(jp.black.total, 22);
  assert.equal(jp.white.total, 26.5);
});

test('空盘全为单官，白方靠贴目获胜', () => {
  const s = scorePosition(createBoard(9), 9, { ruleset: 'chinese', komi: 7.5 });
  assert.equal(s.neutral, 81);
  assert.equal(s.black.total, 0);
  assert.equal(s.white.total, 7.5);
  assert.equal(s.winner, WHITE);
});

test('previewScore 与终局结果一致', () => {
  const board = boardWith(9, split);
  const g = { ...createGame({ size: 9 }), board, phase: 'scoring', passes: 2 };
  const preview = previewScore(g);
  assert.equal(preview.black.total, 27);
  const scored = scorePosition(g.board, g.size, {
    ruleset: g.ruleset, komi: g.komi, captures: g.captures, dead: g.dead,
  });
  assert.deepEqual(preview.black, scored.black);
  assert.deepEqual(preview.white, scored.white);
});

/* ---------------- 棋谱 ---------------- */

test('SGF 导出包含棋盘、贴目、规则与着法', () => {
  let g = createGame({ size: 9, ruleset: 'japanese' });
  g = playMove(g, 2, 2).game; // B[cc]
  g = playMove(g, 6, 6).game; // W[gg]
  g = passTurn(g).game; // B[]

  const sgf = toSGF(g);
  assert.match(sgf, /^\(;GM\[1\]FF\[4\]/);
  assert.match(sgf, /SZ\[9\]/);
  assert.match(sgf, /KM\[6\.5\]/);
  assert.match(sgf, /RU\[Japanese\]/);
  assert.match(sgf, /;B\[cc\];W\[gg\];B\[\]\)$/);
});

test('认输结果写入 SGF 的 RE', () => {
  const g = resign(createGame({ size: 9 }), BLACK);
  assert.match(toSGF(g), /RE\[W\+R\]/);
});

test('数子结果按胜方与差距写入 SGF', () => {
  let g = passTurn(createGame({ size: 9 })).game;
  g = passTurn(g).game;
  g = confirmScore(g, BLACK);
  g = confirmScore(g, WHITE);
  assert.match(toSGF(g), /RE\[W\+7\.5\]/);
});

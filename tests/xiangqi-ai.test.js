import test from 'node:test';
import assert from 'node:assert/strict';

import {
  boardFromRows, createInitialBoard, applyMove, isInCheck, legalMoves,
} from '../src/scripts/games/xiangqi/rules.js';
import { chooseMove, evaluate, LEVELS } from '../src/scripts/games/xiangqi/ai.js';

const INITIAL = createInitialBoard();

const isLegal = (board, side, move) => {
  const piece = board[move.from.y * 9 + move.from.x];
  if (!piece) return false;
  const sideOfPiece = piece === piece.toUpperCase() ? 'red' : 'black';
  if (sideOfPiece !== side) return false;
  return legalMoves(board, move.from.x, move.from.y)
    .some((m) => m.to.x === move.to.x && m.to.y === move.to.y);
};

test('AI 在初始局面返回合法走法', () => {
  const r = chooseMove(INITIAL, 'red', { level: 'normal', random: () => 0 });
  assert.ok(r && r.move, '应返回走法');
  assert.ok(isLegal(INITIAL, 'red', r.move), '走法必须合法');
  assert.equal(r.move.captured, null);
  assert.ok(r.nodes > 100, '确实做了搜索而不是随手一步');
});

test('AI 会吃掉无保护的车', () => {
  const board = boardFromRows([
    'k...r....',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '....R....',
    '.........',
    '....K....',
  ]);
  const r = chooseMove(board, 'red', { level: 'normal', random: () => 0 });
  assert.ok(r);
  assert.deepEqual(r.move.from, { x: 4, y: 7 });
  assert.deepEqual(r.move.to, { x: 4, y: 0 });
  assert.equal(r.move.captured, 'r');
  assert.ok(r.score > 500, '吃车后应大幅领先');
});

test('AI 被将军时必须应将', () => {
  const board = boardFromRows([
    'k...r....',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '....K....',
  ]);
  assert.ok(isInCheck(board, 'red'), '前提：红方被将军');
  const r = chooseMove(board, 'red', { level: 'normal', random: () => 0 });
  assert.ok(r);
  const after = applyMove(board, r.move);
  assert.equal(isInCheck(after, 'red'), false, '应将后不能仍被将');
});

test('AI 不会走出送将的着法', () => {
  // 红车被黑车牵制在中路，任意乱走都会让帅暴露
  const board = boardFromRows([
    '....k....',
    '....r....',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '....R....',
    '....K....',
  ]);
  const r = chooseMove(board, 'red', { level: 'normal', random: () => 0 });
  assert.ok(r);
  const after = applyMove(board, r.move);
  assert.equal(isInCheck(after, 'red'), false);
});

test('三档难度都能在时间预算内给出合法着法', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const budget = LEVELS[level].timeMs + 600;
    const start = Date.now();
    const r = chooseMove(INITIAL, 'red', { level, random: () => 0.5 });
    const ms = Date.now() - start;
    assert.ok(r && r.move, `${level} 应返回走法`);
    assert.ok(isLegal(INITIAL, 'red', r.move), `${level} 走法应合法`);
    assert.ok(ms <= budget, `${level} 用时 ${ms}ms 超出预算 ${budget}ms`);
  }
});

test('困难档搜索深度不低于普通档', () => {
  const easy = chooseMove(INITIAL, 'red', { level: 'easy', random: () => 0 });
  const normal = chooseMove(INITIAL, 'red', { level: 'normal', random: () => 0 });
  assert.ok(easy.depth <= normal.depth);
  assert.ok(normal.depth >= 3, `普通档应至少搜到 3 层，实际 ${normal.depth}`);
});

test('简单档会在接近的着法中扰动，不总是同一手', () => {
  const picks = new Set();
  for (let i = 0; i < 6; i += 1) {
    const r = chooseMove(INITIAL, 'red', { level: 'easy', random: Math.random });
    picks.add(`${r.move.from.x},${r.move.from.y}-${r.move.to.x},${r.move.to.y}`);
  }
  assert.ok(picks.size >= 2, '简单档应有多样性');
});

test('评估函数对等局面接近零', () => {
  const empty = boardFromRows([
    '....k....',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '....K....',
  ]);
  const score = evaluate(empty, 'red');
  assert.ok(Math.abs(score) < 50, `等价局面评分应接近 0，实际 ${score}`);
});

test('评估函数对多子一方给正分', () => {
  const board = boardFromRows([
    '....k....',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '....R....',
    '....K....',
  ]);
  assert.ok(evaluate(board, 'red') > 500);
  assert.ok(evaluate(board, 'black') < -500);
});

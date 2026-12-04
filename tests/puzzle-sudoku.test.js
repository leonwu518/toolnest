/**
 * 数独生成器与对局引擎测试
 * 重点：解合法性、唯一解、挖空数量、填数/笔记/撤销/提示/完成/存档。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countSolutions,
  generatePuzzle,
  generateSolution,
  solve,
  DIFFICULTIES,
  GIVENS_TARGET,
} from '../src/scripts/games/puzzle/sudoku/generator.ts';
import { SudokuGame } from '../src/scripts/games/puzzle/sudoku/engine.ts';

function assertValidSolution(grid) {
  for (let unit = 0; unit < 9; unit += 1) {
    const row = new Set();
    const col = new Set();
    const box = new Set();
    for (let i = 0; i < 9; i += 1) {
      row.add(grid[unit * 9 + i]);
      col.add(grid[i * 9 + unit]);
      const br = Math.floor(unit / 3) * 3 + Math.floor(i / 3);
      const bc = (unit % 3) * 3 + (i % 3);
      box.add(grid[br * 9 + bc]);
    }
    for (const set of [row, col, box]) {
      assert.equal(set.size, 9, `第 ${unit + 1} 组出现重复数字`);
      for (let v = 1; v <= 9; v += 1) assert.ok(set.has(v));
    }
  }
}

const empties = (grid) => grid.reduce((n, v) => (v === 0 ? n + 1 : n), 0);

test('生成的完整盘满足数独约束', () => {
  for (let i = 0; i < 5; i += 1) assertValidSolution(generateSolution());
});

test('求解器能解出题目的唯一答案', () => {
  const p = generatePuzzle('medium');
  const solved = solve(p.puzzle);
  assert.ok(solved);
  assert.deepEqual(solved, p.solution);
  assertValidSolution(solved);
});

test('四种难度都只有唯一解', () => {
  for (const d of DIFFICULTIES) {
    for (let round = 0; round < 2; round += 1) {
      const p = generatePuzzle(d);
      assert.equal(countSolutions(p.puzzle, 2), 1, `${d} 出现多解`);
      assertValidSolution(p.solution);
    }
  }
});

test('提示数符合难度档位，且空格数 = 81 - 提示数', () => {
  for (const d of DIFFICULTIES) {
    const p = generatePuzzle(d);
    assert.ok(p.givens <= GIVENS_TARGET[d], `${d} 提示数 ${p.givens} 超过目标 ${GIVENS_TARGET[d]}`);
    assert.ok(p.givens >= GIVENS_TARGET[d] - 4, `${d} 提示数 ${p.givens} 明显偏多`);
    assert.equal(empties(p.puzzle), 81 - p.givens);
  }
});

test('题目挖空后仍与解不冲突', () => {
  const p = generatePuzzle('hard');
  for (let i = 0; i < 81; i += 1) {
    if (p.puzzle[i] !== 0) assert.equal(p.puzzle[i], p.solution[i]);
  }
});

test('多解盘面能被计数求解器识别', () => {
  /* 空盘有多到数不清的解，计数上限为 2 */
  assert.equal(countSolutions(new Array(81).fill(0), 2), 2);
});

const fixture = generatePuzzle('medium');
const firstEmpty = () => fixture.puzzle.findIndex((v) => v === 0);

/** 找同一行里的两个空格，用于测试同组联动 */
function twoEmptyInRow() {
  for (let r = 0; r < 9; r += 1) {
    const cells = [];
    for (let c = 0; c < 9; c += 1) {
      const i = r * 9 + c;
      if (fixture.puzzle[i] === 0) cells.push(i);
    }
    if (cells.length >= 2) return [cells[0], cells[1]];
  }
  return null;
}

test('初始盘面等于题目，固定格不可修改', () => {
  const game = new SudokuGame(fixture);
  assert.deepEqual(game.grid, fixture.puzzle);
  const given = fixture.puzzle.findIndex((v) => v !== 0);
  assert.equal(game.isFixed(given), true);
  assert.equal(game.setValue(given, 5), false);
  assert.equal(game.erase(given), false);
});

test('填数会写入、清掉该格笔记，并可撤销', () => {
  const game = new SudokuGame(fixture);
  const i = firstEmpty();
  assert.equal(game.setValue(i, fixture.solution[i]), true);
  assert.equal(game.grid[i], fixture.solution[i]);
  assert.equal(game.canUndo(), true);
  game.undo();
  assert.equal(game.grid[i], 0);
  assert.equal(game.canUndo(), false);
});

test('笔记可切换，填入数字后清空该格笔记', () => {
  const game = new SudokuGame(fixture);
  const i = firstEmpty();
  game.toggleNote(i, 3);
  game.toggleNote(i, 7);
  assert.equal(game.noteAt(i), (1 << 3) | (1 << 7));
  game.toggleNote(i, 3);
  assert.equal(game.noteAt(i), 1 << 7);

  game.setValue(i, fixture.solution[i]);
  assert.equal(game.noteAt(i), 0);
});

test('同组格子里的对应笔记会被自动清除', () => {
  const game = new SudokuGame(fixture);
  const pair = twoEmptyInRow();
  assert.ok(pair, '题目应有一行至少两个空格');
  const [a, b] = pair;

  game.toggleNote(b, 5);
  game.setValue(a, 5);
  assert.equal(game.noteAt(b), 0);
});

test('冲突检测标出同行重复的数字', () => {
  const game = new SudokuGame(fixture);
  const pair = twoEmptyInRow();
  assert.ok(pair, '题目应有一行至少两个空格');
  const [a, b] = pair;

  /* 找一个同行里没有的数字，避免误判为与题面冲突 */
  let value = 0;
  for (let v = 1; v <= 9 && !value; v += 1) {
    const row = Math.floor(a / 9);
    const used = new Set();
    for (let c = 0; c < 9; c += 1) used.add(game.grid[row * 9 + c]);
    if (!used.has(v)) value = v;
  }

  game.setValue(a, value);
  game.setValue(b, value);
  const conflicts = game.conflicts();
  assert.ok(conflicts.has(a));
  assert.ok(conflicts.has(b));
});

test('检查答案只标出与解不符的格子', () => {
  const game = new SudokuGame(fixture);
  const i = firstEmpty();
  const wrong = fixture.solution[i] === 9 ? 1 : 9;
  game.setValue(i, wrong);
  assert.deepEqual(game.wrongCells(), [i]);
});

test('提示填入正确数字并锁定该格', () => {
  const game = new SudokuGame(fixture);
  const index = game.hint();
  assert.ok(index >= 0);
  assert.equal(game.grid[index], fixture.solution[index]);
  assert.equal(game.revealed[index], true);
  assert.equal(game.isFixed(index), true);
  assert.equal(game.setValue(index, 0), false);
});

test('填满正确数字后判定完成', () => {
  const game = new SudokuGame(fixture);
  for (let i = 0; i < 81; i += 1) {
    if (game.grid[i] === 0) game.setValue(i, fixture.solution[i]);
  }
  assert.equal(game.completed, true);
  assert.equal(game.filledCount(), 81);
  assert.deepEqual(game.wrongCells(), []);
});

test('存档可恢复盘面、笔记与用时', () => {
  const game = new SudokuGame(fixture);
  const i = firstEmpty();
  game.setValue(i, fixture.solution[i]);
  const j = game.grid.findIndex((v) => v === 0);
  game.toggleNote(j, 4);
  const data = game.serialize(12345);

  const restored = new SudokuGame(fixture, JSON.parse(JSON.stringify(data)));
  assert.deepEqual(restored.grid, game.grid);
  assert.equal(restored.noteAt(j), game.noteAt(j));
  assert.equal(restored.elapsedMs, 12345);
  assert.equal(restored.puzzle.length, 81);
});

test('存档与题目不匹配时被忽略', () => {
  const game = new SudokuGame(fixture);
  const data = game.serialize(100);
  const other = generatePuzzle('easy');
  const restored = new SudokuGame(other, data);
  assert.deepEqual(restored.grid, other.puzzle);
});

test('重来清空填写与计时，但保留题目', () => {
  const game = new SudokuGame(fixture);
  const i = firstEmpty();
  game.setValue(i, fixture.solution[i]);
  game.elapsedMs = 9999;
  game.restart();
  assert.deepEqual(game.grid, fixture.puzzle);
  assert.equal(game.elapsedMs, 0);
  assert.equal(game.canUndo(), false);
  assert.equal(game.completed, false);
});

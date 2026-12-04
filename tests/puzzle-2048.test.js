/**
 * 2048 引擎单元测试
 * 只测纯逻辑：移动、合并、计分、生成、胜负、撤销。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game2048 } from '../src/scripts/games/puzzle/2048/engine.ts';

const SIZE = 4;

function cells(game) {
  const grid = Array.from({ length: SIZE * SIZE }, () => 0);
  for (const t of game.getTiles()) grid[t.row * SIZE + t.col] = t.value;
  return grid;
}

/** 去掉移动后新生成的那枚棋子，便于对整盘断言 */
function settled(game, outcome) {
  const grid = cells(game);
  if (outcome.spawned) grid[outcome.spawned.row * SIZE + outcome.spawned.col] = 0;
  return grid;
}

const rngZero = () => 0;

test('新局放两枚棋子，数值为 2 或 4', () => {
  const game = new Game2048({ rng: rngZero });
  const tiles = game.getTiles();
  assert.equal(tiles.length, 2);
  for (const t of tiles) assert.ok(t.value === 2 || t.value === 4);
  assert.equal(game.getScore(), 0);
});

test('左移：两个 2 合成 4，得 4 分', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 2, row: 0, col: 0 },
    { value: 2, row: 0, col: 1 },
  ]);
  const out = game.move('left');
  assert.equal(out.moved, true);
  assert.equal(out.gained, 4);
  assert.equal(game.getScore(), 4);
  assert.equal(settled(game, out)[0], 4);
  assert.equal(out.merges.length, 1);
  assert.ok(out.spawned, '有效移动应生成新棋子');
});

test('左移：四个 2 合成两个 4，得 8 分，不会连合成 8', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([0, 1, 2, 3].map((col) => ({ value: 2, row: 0, col })));
  const out = game.move('left');
  const row = settled(game, out).slice(0, 4);
  assert.deepEqual(row, [4, 4, 0, 0]);
  assert.equal(out.gained, 8);
});

test('左移：2 2 2 只合成一对，剩下一个 2', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([0, 1, 2].map((col) => ({ value: 2, row: 0, col })));
  const out = game.move('left');
  assert.deepEqual(settled(game, out).slice(0, 4), [4, 2, 0, 0]);
  assert.equal(out.gained, 4);
});

test('左移：2 2 4 不会把新合成的 4 再并给 4', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 2, row: 0, col: 0 },
    { value: 2, row: 0, col: 1 },
    { value: 4, row: 0, col: 2 },
  ]);
  const out = game.move('left');
  assert.deepEqual(settled(game, out).slice(0, 4), [4, 4, 0, 0]);
  assert.equal(out.gained, 4);
});

test('右移把棋子推到最右列', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 2, row: 0, col: 0 },
    { value: 2, row: 0, col: 1 },
  ]);
  const out = game.move('right');
  assert.equal(settled(game, out)[3], 4);
});

test('上移与下移沿列合并', () => {
  const up = new Game2048({ rng: rngZero });
  up.loadTiles([
    { value: 4, row: 0, col: 0 },
    { value: 4, row: 1, col: 0 },
  ]);
  const upOut = up.move('up');
  assert.equal(settled(up, upOut)[0], 8);

  const down = new Game2048({ rng: rngZero });
  down.loadTiles([
    { value: 8, row: 0, col: 0 },
    { value: 8, row: 1, col: 0 },
  ]);
  const downOut = down.move('down');
  assert.equal(settled(down, downOut)[12], 16);
});

test('无效移动：不改变棋盘、不加分、不生成新棋子', () => {
  const game = new Game2048({ rng: rngZero });
  /* 满盘且四邻无同值 */
  const values = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2],
  ];
  const tiles = [];
  values.forEach((row, r) => row.forEach((value, c) => tiles.push({ value, row: r, col: c })));
  game.loadTiles(tiles);
  const before = cells(game);

  const out = game.move('left');
  assert.equal(out.moved, false);
  assert.equal(out.spawned, null);
  assert.equal(out.gained, 0);
  assert.deepEqual(cells(game), before);
  assert.equal(game.getScore(), 0);
});

test('无效移动后仍可撤销上一手有效移动', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 2, row: 0, col: 0 },
    { value: 2, row: 0, col: 1 },
  ]);
  game.move('left');
  assert.equal(game.canUndo(), true);
  game.move('up'); // 顶行已经靠上，无效
  assert.equal(game.canUndo(), true);
  const restored = game.undo();
  assert.equal(restored.score, 0);
});

test('撤销恢复棋盘与分数，且只能撤销一步', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 2, row: 0, col: 0 },
    { value: 2, row: 0, col: 1 },
  ]);
  game.move('left');
  assert.equal(game.getScore(), 4);

  const restored = game.undo();
  assert.equal(restored.score, 0);
  assert.deepEqual(cells(game).slice(0, 4), [2, 2, 0, 0]);
  assert.equal(game.canUndo(), false);
  assert.equal(game.undo(), null);
});

test('连续合并累计得分', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 2, row: 0, col: 0 },
    { value: 2, row: 0, col: 1 },
    { value: 4, row: 1, col: 0 },
    { value: 4, row: 1, col: 1 },
  ]);
  const out = game.move('left');
  assert.equal(out.gained, 12); // 4 + 8
  assert.equal(game.getScore(), 12);
});

test('拼出 2048 判定胜利', () => {
  const game = new Game2048({ rng: rngZero });
  game.loadTiles([
    { value: 1024, row: 0, col: 0 },
    { value: 1024, row: 0, col: 1 },
  ]);
  assert.equal(game.hasWon(), false);
  const out = game.move('left');
  assert.equal(out.won, true);
  assert.equal(game.hasWon(), true);
});

test('棋盘满且无可合并时判定结束', () => {
  const game = new Game2048({ rng: rngZero });
  const values = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 8],
  ];
  const tiles = [];
  values.forEach((row, r) => row.forEach((value, c) => tiles.push({ value, row: r, col: c })));
  game.loadTiles(tiles);
  assert.equal(game.isOver(), true);
});

test('棋盘满但存在相邻同值时不结束', () => {
  const game = new Game2048({ rng: rngZero });
  const values = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 4, 4],
    [4, 2, 4, 2],
  ];
  const tiles = [];
  values.forEach((row, r) => row.forEach((value, c) => tiles.push({ value, row: r, col: c })));
  game.loadTiles(tiles);
  assert.equal(game.isOver(), false);
});

test('注入的随机源决定新棋子的位置与数值', () => {
  const game = new Game2048({ rng: () => 0.95 });
  const tiles = game.getTiles();
  assert.equal(tiles.length, 2);
  for (const t of tiles) assert.equal(t.value, 4);
});

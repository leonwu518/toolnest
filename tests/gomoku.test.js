import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SIZE, BLACK, WHITE, EMPTY, idx, createBoard, inside,
  checkWinAt, scanWinner, isFull, pointName, parsePoint,
} from '../src/scripts/games/gomoku/rules.js';
import {
  createGame, playMove, undo, undoToSide, swapFirst, legalMoves,
} from '../src/scripts/games/gomoku/game.js';
import { chooseMove, pointScore, evaluate, LEVELS } from '../src/scripts/games/gomoku/ai.js';

const put = (board, cells, color) => {
  for (const [x, y] of cells) board[idx(x, y)] = color;
  return board;
};

/* ---------------- 规则 ---------------- */

test('棋盘是 15×15，黑方先行', () => {
  const g = createGame();
  assert.equal(SIZE, 15);
  assert.equal(g.board.length, 225);
  assert.equal(g.turn, BLACK);
  assert.equal(g.moves.length, 0);
  assert.equal(g.result, null);
});

test('横向五连判胜', () => {
  const b = put(createBoard(), [[3, 7], [4, 7], [5, 7], [6, 7], [7, 7]], BLACK);
  const win = checkWinAt(b, 5, 7, BLACK);
  assert.ok(win, '应判胜');
  assert.equal(win.cells.length, 5);
});

test('竖向与两条斜线都能判胜', () => {
  for (const cells of [
    [[4, 3], [4, 4], [4, 5], [4, 6], [4, 7]],
    [[2, 2], [3, 3], [4, 4], [5, 5], [6, 6]],
    [[8, 2], [7, 3], [6, 4], [5, 5], [4, 6]],
  ]) {
    const b = put(createBoard(), cells, WHITE);
    assert.ok(checkWinAt(b, cells[2][0], cells[2][1], WHITE), `应判胜: ${JSON.stringify(cells)}`);
  }
});

test('四连不算胜，长连算胜（无禁手）', () => {
  const four = put(createBoard(), [[3, 7], [4, 7], [5, 7], [6, 7]], BLACK);
  assert.equal(checkWinAt(four, 4, 7, BLACK), null);

  const six = put(createBoard(), [[2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7]], BLACK);
  const win = checkWinAt(six, 4, 7, BLACK);
  assert.ok(win);
  assert.equal(win.cells.length, 6);
});

test('中间一子能把两段接成五连', () => {
  const b = put(createBoard(), [[3, 7], [4, 7], [6, 7], [7, 7]], BLACK);
  b[idx(5, 7)] = BLACK;
  assert.ok(checkWinAt(b, 5, 7, BLACK));
});

test('棋盘边缘与越界不会误判', () => {
  const b = put(createBoard(), [[0, 0], [1, 0], [2, 0], [3, 0]], BLACK);
  assert.equal(checkWinAt(b, 0, 0, BLACK), null, '只有四子');
  assert.equal(checkWinAt(b, -1, 0, BLACK), null, '越界应返回 null');
  assert.equal(checkWinAt(b, 0, 0, WHITE), null, '颜色不符应返回 null');
  assert.equal(inside(14, 14), true);
  assert.equal(inside(15, 0), false);
});

test('scanWinner 能扫出全盘胜者', () => {
  const b = put(createBoard(), [[0, 14], [1, 14], [2, 14], [3, 14], [4, 14]], WHITE);
  assert.equal(scanWinner(b), WHITE);
  assert.equal(scanWinner(createBoard()), EMPTY);
});

test('坐标记法：天元是 H8，可往返解析', () => {
  assert.equal(pointName(7, 7), 'H8');
  assert.equal(pointName(0, 14), 'A1');
  assert.equal(pointName(14, 0), 'O15');
  assert.deepEqual(parsePoint('H8'), { x: 7, y: 7 });
  assert.deepEqual(parsePoint('a1'), { x: 0, y: 14 });
  assert.equal(parsePoint('Z9'), null);
  assert.equal(parsePoint('H16'), null);
});

/* ---------------- 状态机 ---------------- */

test('落子后换手，并记录棋谱', () => {
  let g = createGame();
  g = playMove(g, 7, 7);
  assert.equal(g.board[idx(7, 7)], BLACK);
  assert.equal(g.turn, WHITE);
  assert.equal(g.moves[0].name, 'H8');

  g = playMove(g, 8, 8);
  assert.equal(g.board[idx(8, 8)], WHITE);
  assert.equal(g.turn, BLACK);
  assert.equal(g.moves.length, 2);
});

test('占用点、越界、对局结束后都不能落子', () => {
  let g = playMove(createGame(), 7, 7);
  assert.equal(playMove(g, 7, 7), null, '重复落子应被拒绝');
  assert.equal(playMove(g, -1, 0), null, '越界应被拒绝');
  assert.equal(playMove(g, 15, 15), null, '越界应被拒绝');

  const finished = {
    ...g,
    result: { winner: BLACK, reason: 'five', line: [[7, 7]] },
  };
  assert.equal(playMove(finished, 5, 5), null, '结束后不应再落子');
});

test('成五后记录胜者与连线', () => {
  let g = createGame();
  const seq = [[3, 7], [0, 0], [4, 7], [0, 1], [5, 7], [0, 2], [6, 7], [0, 3], [7, 7]];
  for (const [x, y] of seq) g = playMove(g, x, y);
  assert.ok(g.result, '应有结果');
  assert.equal(g.result.winner, BLACK);
  assert.equal(g.result.reason, 'five');
  assert.equal(g.result.line.length, 5);
});

test('悔棋恢复棋盘、手数与结果', () => {
  let g = createGame();
  const seq = [[3, 7], [0, 0], [4, 7], [0, 1], [5, 7], [0, 2], [6, 7], [0, 3], [7, 7]];
  for (const [x, y] of seq) g = playMove(g, x, y);
  assert.ok(g.result);

  const back = undo(g);
  assert.equal(back.result, null, '悔棋应清除结果');
  assert.equal(back.moves.length, 8);
  assert.equal(back.board[idx(7, 7)], EMPTY, '最后一子应被移除');
  assert.equal(back.turn, BLACK, '应轮到刚被撤销的一方');

  let empty = createGame();
  assert.equal(undo(empty), null, '空棋盘悔棋返回 null');
});

test('undoToSide 会撤到指定一方该走', () => {
  let g = createGame();
  g = playMove(g, 7, 7);            // 黑
  g = playMove(g, 8, 8);            // 白
  g = playMove(g, 6, 6);            // 黑，此时轮到白
  assert.equal(g.turn, WHITE);
  const back = undoToSide(g, BLACK);
  assert.equal(back.turn, BLACK);
  assert.equal(back.moves.length, 2);
});

test('交换先手会重开一局并由另一方先行', () => {
  let g = playMove(createGame(), 7, 7);
  const swapped = swapFirst(g);
  assert.equal(swapped.turn, WHITE);
  assert.equal(swapped.moves.length, 0);
  assert.equal(swapped.board[idx(7, 7)], EMPTY);
});

test('合法落点数量随落子递减', () => {
  const g = playMove(createGame(), 7, 7);
  assert.equal(legalMoves(g).length, 224);
  assert.equal(legalMoves({ ...g, result: { winner: BLACK } }).length, 0);
});

test('棋盘填满时判和棋', () => {
  /* 用周期为 4 的图案铺满棋盘：任何方向最多连成 2 子，不会出现五连。 */
  const pattern = (x, y) => (((x + 2 * y) % 4) < 2 ? BLACK : WHITE);
  const board = createBoard();
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (x === 0 && y === 0) continue; // 留一个空点，最后落这一子
      board[idx(x, y)] = pattern(x, y);
    }
  }
  assert.equal(pattern(0, 0), BLACK, '留出的空点应属于黑方');
  assert.equal(isFull(board), false);

  const g = { board, turn: BLACK, first: BLACK, moves: [], result: null, lastMove: null };
  const next = playMove(g, 0, 0);
  assert.ok(next, '最后一子应能落下');
  assert.equal(isFull(next.board), true, '落子后棋盘应已填满');
  assert.ok(next.result, '应产生结果');
  assert.equal(next.result.reason, 'draw');
  assert.equal(next.result.winner, EMPTY);
});

/* ---------------- AI ---------------- */

test('空棋盘时 AI 落在天元', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const r = chooseMove(createBoard(), BLACK, { level });
    assert.deepEqual(r.move, { x: 7, y: 7 });
    assert.equal(r.reason, 'center');
  }
});

test('AI 立即成五而不是去堵', () => {
  const b = put(createBoard(), [[3, 7], [4, 7], [5, 7], [6, 7]], BLACK);
  put(b, [[3, 9], [4, 9], [5, 9], [6, 9]], WHITE);
  const r = chooseMove(b, BLACK, { level: 'easy' });
  assert.equal(r.reason, 'win');
  assert.ok(r.move.x === 2 || r.move.x === 7, `应在两端成五，实际 ${r.move.x},${r.move.y}`);
  assert.equal(r.move.y, 7);
});

test('对手下一手成五时必须堵住', () => {
  const b = put(createBoard(), [[3, 7], [4, 7], [5, 7], [6, 7]], WHITE);
  put(b, [[2, 10], [8, 10]], BLACK);
  const r = chooseMove(b, BLACK, { level: 'normal' });
  assert.equal(r.reason, 'block');
  assert.equal(r.move.y, 7);
  assert.ok(r.move.x === 2 || r.move.x === 7, `应堵在 2 或 7，实际 ${r.move.x}`);
});

test('AI 会应对活三', () => {
  const b = put(createBoard(), [[5, 7], [6, 7], [7, 7]], WHITE);
  put(b, [[7, 4], [8, 4]], BLACK);
  const r = chooseMove(b, BLACK, { level: 'hard' });
  const ok = (r.move.x === 4 || r.move.x === 8) && r.move.y === 7;
  assert.ok(ok, `活三应堵两端之一，实际 ${r.move.x},${r.move.y}`);
});

test('AI 返回的落点始终合法且不含已占用点', () => {
  const boards = [];
  const seq = [[7, 7], [7, 8], [8, 8], [6, 6], [6, 8], [8, 6], [9, 5], [5, 9]];
  const b = createBoard();
  seq.forEach(([x, y], i) => { b[idx(x, y)] = i % 2 === 0 ? BLACK : WHITE; });
  boards.push(b);

  for (const level of ['easy', 'normal', 'hard']) {
    for (const board of boards) {
      const r = chooseMove(board, BLACK, { level });
      assert.ok(r.move, `${level} 应返回落点`);
      assert.ok(inside(r.move.x, r.move.y), '落点应在棋盘内');
      assert.equal(board[idx(r.move.x, r.move.y)], EMPTY, '落点必须是空点');
      assert.ok(r.ms < 4000, `${level} 耗时异常: ${r.ms}ms`);
    }
  }
});

test('三档难度的搜索深度递进', () => {
  assert.ok(LEVELS.easy.depth < LEVELS.normal.depth);
  assert.ok(LEVELS.normal.depth < LEVELS.hard.depth);
  assert.ok(LEVELS.easy.branch < LEVELS.hard.branch);

  const b = put(createBoard(), [[7, 7], [8, 8], [8, 7], [6, 8]], BLACK);
  put(b, [[6, 6], [9, 9]], WHITE);
  const easy = chooseMove(b, BLACK, { level: 'easy' });
  assert.ok(easy.depth <= 2, `easy 深度应 ≤2，实际 ${easy.depth}`);
});

test('棋型评分能区分五连、活四与单子', () => {
  const empty = createBoard();
  const five = put(createBoard(), [[3, 7], [4, 7], [5, 7], [6, 7]], BLACK);
  const openThree = put(createBoard(), [[5, 7], [6, 7]], BLACK);

  const vFive = pointScore(five, idx(7, 7), BLACK);
  const vFour = pointScore(five, idx(2, 7), BLACK);
  const vThree = pointScore(openThree, idx(7, 7), BLACK);
  const vLone = pointScore(empty, idx(7, 7), BLACK);

  assert.ok(vFive > vFour, '成五分应高于成四');
  assert.ok(vFour > vThree, '成四分应高于成三');
  assert.ok(vThree > vLone, '成三分应高于单子');
});

test('静态评估站在轮走方一侧，并为双方都返回有限值', () => {
  // 黑方两子成形、白方散落：黑方视角应为正，白方视角应为负
  const b = put(createBoard(), [[7, 7], [8, 7], [9, 7]], BLACK);
  put(b, [[2, 2]], WHITE);
  const forBlack = evaluate(b, BLACK);
  const forWhite = evaluate(b, WHITE);
  assert.ok(Number.isFinite(forBlack) && Number.isFinite(forWhite));
  assert.ok(forBlack > 0, `黑方视角应为正，实际 ${forBlack}`);
  assert.ok(forWhite < 0, `白方视角应为负，实际 ${forWhite}`);
  assert.ok(forBlack > 100, '成形的三子应有明显优势');
});

test('自我对弈 40 手，AI 每手都合法', () => {
  let g = createGame();
  let plies = 0;
  while (!g.result && plies < 40) {
    const level = plies % 2 === 0 ? 'normal' : 'easy';
    const r = chooseMove(g.board, g.turn, { level });
    assert.ok(r.move, `第 ${plies + 1} 手应返回落点`);
    assert.equal(g.board[idx(r.move.x, r.move.y)], EMPTY, `第 ${plies + 1} 手落在已占用点`);
    const next = playMove(g, r.move.x, r.move.y);
    assert.ok(next, `第 ${plies + 1} 手应能落子`);
    g = next;
    plies += 1;
  }
  assert.equal(g.moves.length, plies);
  assert.ok(plies >= 20, `对局过早结束: ${plies} 手`);
});

test('棋盘将满且无胜者时 AI 仍能出手', () => {
  const pattern = (x, y) => (((x + 2 * y) % 4) < 2 ? BLACK : WHITE);
  const board = createBoard();
  let holes = 0;
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      board[idx(x, y)] = pattern(x, y);
    }
  }
  // 挖掉三个连续空点（位于同一行，颜色交替，不会立刻成五）
  const holesAt = [[6, 7], [7, 7], [8, 7]];
  for (const [x, y] of holesAt) { board[idx(x, y)] = EMPTY; holes += 1; }
  assert.equal(holes, 3);

  const turn = pattern(6, 7);
  const r = chooseMove(board, turn, { level: 'normal' });
  assert.ok(r.move, '应返回落点');
  assert.equal(board[idx(r.move.x, r.move.y)], EMPTY);
});

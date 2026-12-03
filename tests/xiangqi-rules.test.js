/**
 * 中国象棋规则引擎测试
 *
 * 重点覆盖容易出错的特殊规则：蹩马腿、塞象眼、炮架、将帅照面、
 * 兵卒过河、九宫限制，以及将军/将死/困毙与状态机的悔棋、交换先手。
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WIDTH, HEIGHT, SIZE, RED, BLACK, idx, sideOf, typeOf, opposite,
  createInitialBoard, boardFromRows, pseudoLegalMoves, legalMoves, allLegalMoves,
  findKing, applyMove, generalsFacing, isInCheck, gameStatus,
} from '../src/scripts/games/xiangqi/rules.js';
import {
  formatMove, formatMoveCoord, serializePosition, parseCoordMove,
} from '../src/scripts/games/xiangqi/notation.js';
import {
  createGame, movesFrom, playMove, undo, restart, swapFirst, currentPosition, notationText,
} from '../src/scripts/games/xiangqi/game.js';

const tos = (moves) => moves.map((m) => `${m.to.x},${m.to.y}`).sort();
const has = (moves, x, y) => moves.some((m) => m.to.x === x && m.to.y === y);

// ---------- 基础与初始局面 ----------

test('棋盘尺寸 9x10，共 90 格', () => {
  assert.equal(WIDTH, 9);
  assert.equal(HEIGHT, 10);
  assert.equal(SIZE, 90);
});

test('初始棋盘 32 枚棋子，红帅黑将各一', () => {
  const b = createInitialBoard();
  assert.equal(b.filter(Boolean).length, 32);
  assert.deepEqual(findKing(b, RED), { x: 4, y: 9 });
  assert.deepEqual(findKing(b, BLACK), { x: 4, y: 0 });
});

test('棋子大小写区分阵营', () => {
  assert.equal(sideOf('R'), RED);
  assert.equal(sideOf('r'), BLACK);
  assert.equal(sideOf('.'), null);
  assert.equal(typeOf('p'), 'P');
  assert.equal(opposite(RED), BLACK);
});

test('boardFromRows 正确构造 90 格', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  const b = boardFromRows(rows);
  assert.equal(b.length, 90);
  assert.equal(b.filter(Boolean).length, 0);
});

test('boardFromRows 拒绝错误行数', () => {
  assert.throws(() => boardFromRows(['.........']));
});

// ---------- 车 ----------

test('车在空盘控制四个方向共 17 点', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '...R.....';
  const b = boardFromRows(rows);
  assert.equal(pseudoLegalMoves(b, 3, 4).length, 17);
});

test('车不能越过棋子，可吃对方子不可吃己方子', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '..R.r.R..'; // 己方车(2)、对方车(4)、己方车(6)
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 2, 4);
  assert.ok(has(m, 3, 4));
  assert.ok(has(m, 4, 4)); // 吃对方车
  assert.ok(!has(m, 5, 4)); // 被挡
  assert.ok(!has(m, 6, 4)); // 己方车不可吃
});

// ---------- 马 ----------

test('马在空盘中心有 8 个落点', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '....N....';
  const b = boardFromRows(rows);
  assert.equal(pseudoLegalMoves(b, 4, 4).length, 8);
});

test('蹩马腿：横向马腿被占，上下两个日字被禁', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '....N....';
  rows[4] = '....NP...'; // (5,4) 堵住向右的马腿
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 4);
  // 向右上 (6,3)/(6,5) 和向右下 的马腿在 (5,4)，被堵
  assert.ok(!has(m, 6, 3));
  assert.ok(!has(m, 6, 5));
  // 向左的日字仍可走
  assert.ok(has(m, 2, 3));
});

test('蹩马腿：纵向马腿被占，左右两个日字被禁', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '....N....';
  rows[3] = '....P....'; // (4,3) 堵住向上的马腿
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 4);
  assert.ok(!has(m, 5, 2));
  assert.ok(!has(m, 3, 2));
  assert.ok(has(m, 6, 3));
});

// ---------- 相/象 ----------

test('相在空盘中心有 4 个田字落点', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[7] = '....B....'; // 红相在己方半场
  const b = boardFromRows(rows);
  assert.equal(pseudoLegalMoves(b, 4, 7).length, 4);
});

test('相不能过河', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[5] = '....B....'; // 红相在 y=5，过河落点 y=4 应被禁
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 5);
  assert.ok(!has(m, 2, 4));
  assert.ok(!has(m, 6, 4));
  assert.ok(has(m, 2, 7));
});

test('塞象眼：中点被占则田字不可走', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[7] = '....B....';
  rows[6] = '.....P...'; // (5,6) 塞住往右下 (6,5) 的象眼
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 7);
  assert.ok(!has(m, 6, 5));
  assert.ok(has(m, 2, 5));
});

test('黑象镜像：不能过河到 y>=5', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '....b....';
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 4);
  assert.ok(!has(m, 2, 5));
  assert.ok(has(m, 2, 2));
});

// ---------- 仕/士 ----------

test('仕只在九宫斜走一步', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[8] = '....A....'; // 红仕在 (4,8)
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 8);
  assert.deepEqual(tos(m), ['3,7', '3,9', '5,7', '5,9']);
});

test('仕走到九宫边缘后落点受限', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[7] = '...A.....'; // (3,7) 九宫角
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 3, 7);
  assert.deepEqual(tos(m), ['4,8']);
});

// ---------- 将/帅 ----------

test('帅只在九宫直走一步', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[8] = '....K....';
  const b = boardFromRows(rows);
  assert.deepEqual(tos(pseudoLegalMoves(b, 4, 8)), ['3,8', '4,7', '4,9', '5,8']);
});

test('将帅照面检测：同列无子为真，中间有子为假', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[9] = '....K....';
  const b = boardFromRows(rows);
  assert.equal(generalsFacing(b), true);
  rows[4] = '....P....';
  const b2 = boardFromRows(rows);
  assert.equal(generalsFacing(b2), false);
});

test('飞将：将帅同列无子，帅可吃掉对方将', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[9] = '....K....';
  const b = boardFromRows(rows);
  assert.ok(has(pseudoLegalMoves(b, 4, 9), 4, 0));
});

// ---------- 炮 ----------

test('炮不吃子时走法同车', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '...C.....';
  const b = boardFromRows(rows);
  assert.equal(pseudoLegalMoves(b, 3, 4).length, 17);
});

test('炮吃子必须隔恰好一个炮架', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '..C.p....'; // 炮(2) 炮架 p(4) 目标 p(5)? 需重排
  // 重新摆：炮在(2,4)，炮架在(4,4)，目标对方子在(6,4)
  rows[4] = '..C.p.p..';
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 2, 4);
  assert.ok(!has(m, 4, 4)); // 炮架本身不可吃（无炮架隔）
  assert.ok(has(m, 6, 4)); // 隔一个炮架可吃 (6,4)
  assert.ok(has(m, 3, 4)); // 炮架之前可走
  assert.ok(!has(m, 5, 4)); // 炮架之后紧邻不可落
});

test('炮不能隔两个子吃子', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '..Cppp...'; // 炮(2), 炮架(3), 敌子(4), 敌子(5)
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 2, 4);
  assert.ok(has(m, 4, 4)); // 隔一个炮架可吃(4,4)
  assert.ok(!has(m, 5, 4)); // 隔两个子不可吃(5,4)
});

// ---------- 兵/卒 ----------

test('红兵未过河只能前进', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[6] = '....P....'; // y=6 未过河
  const b = boardFromRows(rows);
  assert.deepEqual(tos(pseudoLegalMoves(b, 4, 6)), ['4,5']);
});

test('红兵过河后可进可横不可退', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[4] = '....P....'; // y=4 已过河
  const b = boardFromRows(rows);
  const m = pseudoLegalMoves(b, 4, 4);
  assert.deepEqual(tos(m), ['3,4', '4,3', '5,4']);
});

test('黑卒过河后可进可横不可退', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[5] = '....p....';
  const b = boardFromRows(rows);
  assert.deepEqual(tos(pseudoLegalMoves(b, 4, 5)), ['3,5', '4,6', '5,5']);
});

// ---------- 将军 / 将死 / 困毙 ----------

test('车将军检测', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[9] = '....K....';
  rows[1] = 'R........'; // 黑车(0,1) 横向不在将同列，纵向看 (0列)不是将列
  // 放一个在将同列的车
  rows[1] = '....r....'; // 黑车在 (4,1)，将(4,0)，红帅(4,9)
  const b = boardFromRows(rows);
  // 红是否被将：黑车(4,1) 沿列向下，中间 (4,2..8) 空，直到 (4,9) 红帅 → 被将
  assert.equal(isInCheck(b, RED), true);
});

test('炮需要炮架才能将军', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[9] = '....K....';
  rows[1] = '....c....'; // 黑炮(4,1) 与红帅同列，中间无子 → 不构成将军
  const b = boardFromRows(rows);
  assert.equal(isInCheck(b, RED), false);
  rows[5] = '....p....'; // 中间加一个炮架（黑卒）
  const b2 = boardFromRows(rows);
  assert.equal(isInCheck(b2, RED), true);
});

test('马将军检测', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[9] = '....K....';
  rows[7] = '...n.....'; // 黑马(3,7) 可跳到 (4,9) 吃帅？马走日 (3,7)->(4,9) dx=1,dy=2
  const b = boardFromRows(rows);
  assert.equal(isInCheck(b, RED), true);
});

test('将死判定：贴身车将军且无路可逃', () => {
  // 黑将(4,0)；红车(4,1)贴身将军，红车(3,2)封住(3,0)，红车(5,2)封住(5,0)
  // 红帅(4,9) 与将同列但中间多子，不构成照面
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[1] = '....R....'; // 红车(4,1) 将军
  rows[2] = '...R.R...'; // 红车(3,2)(5,2) 封锁两翼
  rows[9] = '....K....';
  const b = boardFromRows(rows);
  assert.equal(isInCheck(b, BLACK), true);
  assert.equal(allLegalMoves(b, BLACK).length, 0);
  assert.equal(gameStatus(b, BLACK), 'checkmate');
});

test('困毙判定：无棋可走但未被将', () => {
  // 黑将(4,0) 被红车(3,1)(5,1)封住左右，红兵(4,2)封住中路且不构成将军
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[1] = '...R.R...'; // 封住 (3,0)/(5,0) 与 (3,1)/(5,1)
  rows[2] = '....P....'; // 红兵(4,2) 封住 (4,1)，未将军
  rows[9] = '....K....';
  const b = boardFromRows(rows);
  assert.equal(isInCheck(b, BLACK), false);
  assert.equal(allLegalMoves(b, BLACK).length, 0);
  assert.equal(gameStatus(b, BLACK), 'stalemate');
});

test('合法走法过滤：不能送将（走后自己被将）', () => {
  // 红帅(4,9)，黑车(4,1)同列，中间由红相(4,5)挡；红相离开则该列被将
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[1] = '....r....';
  rows[5] = '....B....'; // 红相挡在中间
  rows[9] = '....K....';
  const b = boardFromRows(rows);
  const m = legalMoves(b, 4, 5);
  // 相往 (2,3)/(6,3)/(2,7)/(6,7) 走，都会让黑车直将红帅 → 全部非法
  assert.equal(m.length, 0);
});

// ---------- 记谱 ----------

test('记谱：炮二平五', () => {
  const b = createInitialBoard();
  // 红炮 (1,7) 走到 (4,7) 是"炮二平五"？初始右炮在(7,7)=炮八
  // 取 (7,7) 红炮，红方视角路数 = 9 - x = 2 → 炮二
  const move = { from: { x: 7, y: 7 }, to: { x: 4, y: 7 }, piece: 'C', captured: null };
  assert.equal(formatMove(b, move), '炮二平五');
});

test('记谱：马8进7（黑马）', () => {
  const b = createInitialBoard();
  // 黑马初始 (7,0)，黑方视角路数 = x+1 = 8 → 马8，进到 (6,2) 目标路数 7
  const move = { from: { x: 7, y: 0 }, to: { x: 6, y: 2 }, piece: 'n', captured: null };
  assert.equal(formatMove(b, move), '马8进7');
});

test('记谱：同一路两车用前/后', () => {
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '....k....';
  rows[9] = '....K....';
  rows[3] = 'R........';
  rows[7] = 'R........';
  const b = boardFromRows(rows);
  // 红车在 (0,3) 与 (0,7)，红方 y 小者在前 → (0,3) 是前车
  assert.equal(formatMove(b, { from: { x: 0, y: 3 }, to: { x: 0, y: 2 }, piece: 'R' }), '前车进一');
  assert.equal(formatMove(b, { from: { x: 0, y: 7 }, to: { x: 0, y: 6 }, piece: 'R' }), '后车进一');
});

test('坐标记法与解析互逆', () => {
  const move = { from: { x: 4, y: 9 }, to: { x: 4, y: 8 }, piece: 'K' };
  const coord = formatMoveCoord(move);
  assert.equal(coord, 'e9e8');
  assert.deepEqual(parseCoordMove(coord), { from: { x: 4, y: 9 }, to: { x: 4, y: 8 } });
});

test('局面序列化：初始局面 w/b 后缀', () => {
  const b = createInitialBoard();
  assert.ok(serializePosition(b, RED).endsWith(' w'));
  assert.ok(serializePosition(b, BLACK).endsWith(' b'));
});

// ---------- 状态机 ----------

test('createGame 红先，状态 ongoing', () => {
  const g = createGame();
  assert.equal(g.turn, RED);
  assert.equal(g.status, 'ongoing');
  assert.equal(g.moves.length, 0);
});

test('playMove 合法落子切换回合并记录棋谱', () => {
  const g = createGame();
  const g2 = playMove(g, { x: 1, y: 7 }, { x: 4, y: 7 });
  assert.ok(g2);
  assert.equal(g2.turn, BLACK);
  assert.equal(g2.moves.length, 1);
  assert.equal(g2.moves[0].san, '炮八平五');
  assert.equal(g.moves.length, 0); // 原对象不变
});

test('playMove 非法走法返回 null', () => {
  const g = createGame();
  assert.equal(playMove(g, { x: 0, y: 9 }, { x: 5, y: 5 }), null); // 车不能斜走
  assert.equal(playMove(g, { x: 4, y: 9 }, { x: 4, y: 5 }), null); // 帅不能出九宫
});

test('movesFrom 返回可落点', () => {
  const g = createGame();
  const m = movesFrom(g, 1, 7); // 红炮
  assert.ok(m.length > 0);
});

test('悔棋回到上一步之前', () => {
  const g = createGame();
  const g1 = playMove(g, { x: 1, y: 7 }, { x: 4, y: 7 });
  const g2 = playMove(g1, { x: 7, y: 0 }, { x: 6, y: 2 });
  const g3 = undo(g2);
  assert.equal(g3.moves.length, 1);
  assert.equal(g3.turn, BLACK);
  assert.equal(g3.board[idx(6, 2)], null);
  assert.equal(g3.board[idx(7, 0)], 'n');
});

test('悔棋到底不改变初始局面', () => {
  const g = createGame();
  assert.equal(undo(g), g);
});

test('重新开始与交换先手', () => {
  const g = createGame();
  assert.equal(restart(g).turn, RED);
  assert.equal(swapFirst(g).turn, BLACK);
  assert.equal(swapFirst(g).first, BLACK);
});

test('棋谱文本包含中文记法', () => {
  const g = createGame();
  const g2 = playMove(g, { x: 1, y: 7 }, { x: 4, y: 7 });
  assert.ok(notationText(g2).includes('炮八平五'));
  assert.equal(notationText(g), '');
});

test('currentPosition 输出 w/b 局面', () => {
  assert.ok(currentPosition(createGame()).endsWith(' w'));
});

test('playMove 将死时写入 result', () => {
  // 红方走一步成杀：黑将(4,0)，红车(3,0)/(5,0)封住两翼，红车(4,3)进到(4,1)贴将
  const rows = Array.from({ length: HEIGHT }, () => '.........');
  rows[0] = '...RkR...';
  rows[3] = '....R....';
  rows[9] = '....K....';
  const board = boardFromRows(rows);
  const g = { ...createGame(), board, turn: RED, first: RED, status: 'ongoing', moves: [] };
  const g2 = playMove(g, { x: 4, y: 3 }, { x: 4, y: 1 });
  assert.ok(g2, '该步应合法');
  assert.equal(g2.status, 'checkmate');
  assert.deepEqual(g2.result, { winner: RED, reason: 'checkmate' });
  assert.equal(g2.moves[0].san, '车五进二');
});

test('applyMove 不修改原棋盘', () => {
  const b = createInitialBoard();
  const before = b.slice();
  const mv = pseudoLegalMoves(b, 1, 7)[0];
  applyMove(b, mv);
  assert.deepEqual(b, before);
});

test('allLegalMoves 初始局面红方步数合理', () => {
  const b = createInitialBoard();
  const m = allLegalMoves(b, RED);
  assert.ok(m.length >= 40 && m.length <= 50, `红方合法走法 ${m.length}`);
});

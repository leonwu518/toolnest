import test from 'node:test';
import assert from 'node:assert/strict';

import {
  START_FEN, WHITE, BLACK, PROMOTION_TYPES, parseFEN, toFEN, positionKey,
  squareIndex, squareName, generateMoves, applyMove, inCheck, isAttacked,
  kingSquare, perft, movesFrom, boardToFEN,
} from '../src/scripts/games/chess/rules.js';
import {
  createGame, playMove, undo, resign, detectResult, isInsufficientMaterial,
} from '../src/scripts/games/chess/game.js';
import { toSAN, toPGN, resultString } from '../src/scripts/games/chess/notation.js';

const gameFrom = (fen) => createGame({ fen });

/** 走一手 SAN：按记谱找着法，顺带验证 SAN 生成 */
function play(game, san) {
  const move = generateMoves(game).find((m) => toSAN(game, m) === san);
  assert.ok(move, `找不到着法 ${san}`);
  const res = playMove(game, move.from, move.to, move.promotion);
  assert.equal(res.ok, true, `${san} 应当合法`);
  return res.game;
}

function playLine(game, line) {
  return line.split(' ').reduce((acc, san) => play(acc, san), game);
}

const fromMoves = (state, name) => generateMoves(state).filter((m) => m.from === squareIndex(name));

/* ---------------- 棋盘与 FEN ---------------- */

test('初始局面：白先、20 个合法着法、FEN 可往返', () => {
  const g = createGame();
  assert.equal(g.turn, WHITE);
  assert.equal(g.moves.length, 0);
  assert.equal(g.result, null);
  assert.equal(toFEN(g), START_FEN);
  assert.equal(generateMoves(g).length, 20);

  const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  assert.equal(toFEN(parseFEN(fen)), fen);
});

test('坐标换算：a8 = 0、h1 = 63、e4 = 36', () => {
  assert.equal(squareIndex('a8'), 0);
  assert.equal(squareIndex('h1'), 63);
  assert.equal(squareIndex('e4'), 36);
  assert.equal(squareName(0), 'a8');
  assert.equal(squareName(63), 'h1');
  assert.equal(squareIndex('j9'), null);
});

test('perft 与公认节点数一致（含易位、吃过路兵、升变、牵制）', () => {
  const cases = [
    [START_FEN, 3, 8902],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 2, 2039],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 3, 2812],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ];
  for (const [fen, depth, expected] of cases) {
    assert.equal(perft(parseFEN(fen), depth), expected, `${fen} 深度 ${depth}`);
  }
});

/* ---------------- 王的安危 ---------------- */

test('开局时双方都不被将军，王在 e1 / e8', () => {
  const g = createGame();
  assert.equal(kingSquare(g.board, WHITE), squareIndex('e1'));
  assert.equal(kingSquare(g.board, BLACK), squareIndex('e8'));
  assert.equal(inCheck(g, WHITE), false);
  assert.equal(inCheck(g, BLACK), false);
});

test('被攻击的格子判断：兵只斜吃、车不吃拐角', () => {
  const board = parseFEN('4k3/8/8/8/8/4p3/3P4/4K3 w - - 0 1').board;
  /* 黑兵 e3 攻击 d2 与 f2，不攻击 e2 */
  assert.equal(isAttacked(board, squareIndex('d2'), BLACK), true);
  assert.equal(isAttacked(board, squareIndex('f2'), BLACK), true);
  assert.equal(isAttacked(board, squareIndex('e2'), BLACK), false);

  const rookBoard = parseFEN('4k3/8/8/8/3R4/8/8/4K3 w - - 0 1').board;
  assert.equal(isAttacked(rookBoard, squareIndex('d8'), WHITE), true);
  assert.equal(isAttacked(rookBoard, squareIndex('e4'), WHITE), true);
  assert.equal(isAttacked(rookBoard, squareIndex('e5'), WHITE), false);
});

test('被牵制的子不能动', () => {
  /* 黑象 e7 被白车 e2 钉在 e8 王前 */
  const g = gameFrom('4k3/4b3/8/8/8/8/4R3/4K3 b - - 0 1');
  const bishopMoves = movesFrom(g, squareIndex('e7'));
  assert.equal(bishopMoves.length, 0, '象被牵制，一步都不能走');
  assert.equal(generateMoves(g).length, 4, '只剩王的四个格子');
});

test('王不能停留在被攻击的线上', () => {
  /* 黑车 e8 控制 e 线，白王只能往左右两侧走 */
  const g = gameFrom('4r3/8/8/8/8/8/4K3/8 w - - 0 1');
  assert.ok(inCheck(g, WHITE), '王在 e 线上，本来就被将军');
  const king = fromMoves(g, 'e2').map((m) => squareName(m.to)).sort();
  assert.deepEqual(king, ['d1', 'd2', 'd3', 'f1', 'f2', 'f3'], '一步都不能留在 e 线');
});

/* ---------------- 王车易位 ---------------- */

test('两侧易位都在，且王的落点是 g1 / c1', () => {
  const g = gameFrom('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const castles = fromMoves(g, 'e1').filter((m) => m.castle);
  assert.equal(castles.length, 2);
  const bySide = Object.fromEntries(castles.map((m) => [m.castle, squareName(m.to)]));
  assert.deepEqual(bySide, { k: 'g1', q: 'c1' });
});

test('中间有子、王被将、经过被攻击的格子都不能易位', () => {
  const blocked = gameFrom('r3k2r/8/8/8/8/8/8/R2QK2R w KQkq - 0 1');
  assert.deepEqual(
    fromMoves(blocked, 'e1').filter((m) => m.castle).map((m) => m.castle),
    ['k'],
    'd1 有后，长易位被挡，短易位仍然可以',
  );

  const throughCheck = gameFrom('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const castle = throughCheck && fromMoves(throughCheck, 'e1').filter((m) => m.castle);
  assert.deepEqual(castle.map((m) => m.castle), ['q'], 'f1 被车控制，短易位不可用');

  const inCheck = gameFrom('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1');
  assert.equal(fromMoves(inCheck, 'e1').filter((m) => m.castle).length, 0, '正在被将不能易位');
});

test('易位同时移动车，且丢掉两侧易位权', () => {
  const g = gameFrom('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const res = playMove(g, squareIndex('e1'), squareIndex('g1'));
  assert.equal(res.ok, true);
  assert.equal(res.game.board[squareIndex('g1')], 'K');
  assert.equal(res.game.board[squareIndex('f1')], 'R');
  assert.equal(res.game.board[squareIndex('h1')], null);
  assert.equal(res.game.castling.K, false);
  assert.equal(res.game.castling.Q, false);
  assert.equal(res.game.castling.q, true, '黑方易位权不受影响');
  assert.equal(res.move.san, 'O-O');
});

test('王动过、车被吃都会消掉易位权', () => {
  let g = gameFrom('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  g = play(g, 'Kf1');
  g = play(g, 'Kf8');
  g = play(g, 'Ke1');
  assert.equal(g.castling.K, false);
  assert.equal(g.castling.Q, false);

  /* 黑兵 g2 吃 h1 车（升变），白方短易位权随之作废 */
  const capture = gameFrom('r3k2r/8/8/8/8/8/6p1/R3K2R b KQkq - 0 1');
  const res = playMove(capture, squareIndex('g2'), squareIndex('h1'), 'q');
  assert.equal(res.ok, true);
  assert.equal(res.game.castling.K, false);
  assert.equal(res.game.castling.Q, true);
});

/* ---------------- 吃过路兵 ---------------- */

test('吃过路兵：只在下一手有效，被吃的兵从旁路拿走', () => {
  let g = createGame();
  g = playLine(g, 'e4 a6 e5 d5');
  assert.equal(g.ep, squareIndex('d6'));

  const res = playMove(g, squareIndex('e5'), squareIndex('d6'));
  assert.equal(res.ok, true);
  assert.equal(res.game.board[squareIndex('d6')], 'P');
  assert.equal(res.game.board[squareIndex('d5')], null, 'd5 的黑兵被提掉');
  assert.equal(res.move.san, 'exd6');
  assert.equal(res.game.ep, null);
});

test('错过一手就不能再吃过路兵', () => {
  let g = createGame();
  g = playLine(g, 'e4 a6 e5 d5');
  g = play(g, 'Nf3');
  assert.equal(g.ep, null);
  g = play(g, 'Nc6');
  const ep = playMove(g, squareIndex('e5'), squareIndex('d6'));
  assert.equal(ep.ok, false, 'd6 已不是合法的吃过路兵目标');
});

test('吃过路兵不能让己方王被将（牵制时禁止）', () => {
  /* 白王 e1、白兵 e5、黑兵 d5、黑车 e8：吃过路兵会同时移开 e 线两子 */
  const g = gameFrom('4r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  const ep = playMove(g, squareIndex('e5'), squareIndex('d6'));
  assert.equal(ep.ok, false, 'e 线暴露，吃过路兵非法');
});

/* ---------------- 升变 ---------------- */

test('兵到底线给出四个升变选项，落子后变成所选棋子', () => {
  const g = gameFrom('8/4P3/8/8/8/8/8/K6k w - - 0 1');
  const options = fromMoves(g, 'e7').filter((m) => m.to === squareIndex('e8'));
  assert.deepEqual(options.map((m) => m.promotion).sort(), [...PROMOTION_TYPES].sort());

  const res = playMove(g, squareIndex('e7'), squareIndex('e8'), 'n');
  assert.equal(res.ok, true);
  assert.equal(res.game.board[squareIndex('e8')], 'N');
  assert.equal(res.move.san, 'e8=N');
});

test('升变不指定棋子时要求选择，不会默认成后', () => {
  const g = gameFrom('8/4P3/8/8/8/8/8/K6k w - - 0 1');
  const res = playMove(g, squareIndex('e7'), squareIndex('e8'));
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'promotion');
  assert.equal(res.options.length, 4);
});

test('升变记谱带 = 与将军号', () => {
  /* 白兵 b7 升后，b8 的后顺着第 8 横线将军 a8 的黑王 */
  const g = gameFrom('k7/1P6/8/8/8/8/8/K7 w - - 0 1');
  const move = generateMoves(g).find((m) => m.to === squareIndex('b8') && m.promotion === 'q');
  assert.ok(move);
  assert.equal(toSAN(g, move), 'b8=Q+');
});

/* ---------------- 将死 / 逼和 / 和棋 ---------------- */

test('愚人杀：将死后黑方获胜，且没有合法着法', () => {
  let g = createGame();
  g = playLine(g, 'f3 e5 g4 Qh4#');
  assert.ok(g.result);
  assert.equal(g.result.reason, 'checkmate');
  assert.equal(g.result.winner, BLACK);
  assert.equal(generateMoves(g).length, 0);
  assert.ok(inCheck(g, WHITE));
});

test('背线将死：车切进第八横线', () => {
  /* 黑王 g8 被自己的三个兵堵死，白车 e8 一击致命 */
  const g = gameFrom('6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1');
  const next = play(g, 'Re8#');
  assert.equal(next.result.reason, 'checkmate');
  assert.equal(next.result.winner, WHITE);
  assert.equal(generateMoves(next).length, 0);
});

test('逼和：无子可动且不被将，判和', () => {
  const g = gameFrom('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(inCheck(g, BLACK), false);
  assert.equal(generateMoves(g).length, 0);
  const result = detectResult(g, [positionKey(g)]);
  assert.equal(result.reason, 'stalemate');
  assert.equal(result.winner, null);
});

test('三次重复局面自动判和', () => {
  let g = createGame();
  g = playLine(g, 'Nf3 Nf6 Ng1 Ng8');
  assert.equal(g.result, null, '同一局面出现两次还不算和');
  g = playLine(g, 'Nf3 Nf6 Ng1 Ng8');
  assert.ok(g.result, '第三次出现应判和');
  assert.equal(g.result.reason, 'repetition');
  assert.equal(g.result.winner, null);
});

test('五十回合规则：半回合计数到 100 判和', () => {
  const g = gameFrom('7k/8/8/8/8/8/8/K7 w - - 99 60');
  const next = play(g, 'Kb1');
  assert.ok(next.result);
  assert.equal(next.result.reason, 'fifty');
});

test('吃子或兵动会把半回合计数清零', () => {
  let g = createGame();
  g = playLine(g, 'Nf3 Nf6');
  assert.equal(g.halfmove, 2);
  g = play(g, 'Ng1');
  g = play(g, 'Ng8');
  assert.equal(g.halfmove, 4);
  g = play(g, 'e4');
  assert.equal(g.halfmove, 0, '兵动清零');
});

test('子力不足判和', () => {
  assert.equal(isInsufficientMaterial(parseFEN('8/8/8/4k3/8/8/8/4K3 w - - 0 1').board), true);
  assert.equal(isInsufficientMaterial(parseFEN('8/8/8/4k3/8/8/8/3BK3 w - - 0 1').board), true);
  assert.equal(isInsufficientMaterial(parseFEN('8/8/8/4k3/8/8/8/3NK3 w - - 0 1').board), true);
  assert.equal(isInsufficientMaterial(parseFEN('8/8/2b5/4k3/8/8/8/3BK3 w - - 0 1').board), true, '同色格单象');
  assert.equal(isInsufficientMaterial(parseFEN('8/8/8/4k3/8/8/8/3RK3 w - - 0 1').board), false, '有车不算');
  assert.equal(isInsufficientMaterial(parseFEN('8/8/3b4/4k3/8/8/8/3BK3 w - - 0 1').board), false, '异色格双象');
});

test('认输：对方获胜，之后再落子无效', () => {
  const g = play(createGame(), 'e4');
  const resigned = resign(g, BLACK);
  assert.equal(resigned.result.winner, WHITE);
  assert.equal(resigned.result.reason, 'resign');
  const after = playMove(resigned, squareIndex('e7'), squareIndex('e5'));
  assert.equal(after.ok, false);
  assert.equal(after.reason, 'finished');
});

/* ---------------- 悔棋 ---------------- */

test('悔棋逐手回滚棋盘、轮次与易位权', () => {
  let g = createGame();
  g = playLine(g, 'e4 e5 Nf3 Nc6');
  assert.equal(g.moves.length, 4);

  g = undo(g);
  assert.equal(g.moves.length, 3);
  assert.equal(g.turn, BLACK);
  assert.equal(g.board[squareIndex('c6')], null);
  assert.equal(g.board[squareIndex('b8')], 'n');

  g = undo(g);
  g = undo(g);
  assert.equal(g.moves.length, 1);
  assert.equal(g.board[squareIndex('e5')], null);
  assert.equal(g.ep, squareIndex('e3'), '回到 e4 之后，吃过路兵目标也应恢复');
});

test('悔棋可以一路退回开局，开局再悔无效', () => {
  let g = playLine(createGame(), 'e4 e5');
  g = undo(g);
  g = undo(g);
  assert.equal(g.moves.length, 0);
  assert.equal(toFEN(g), START_FEN);
  assert.equal(undo(g), null);
});

/* ---------------- 记谱与 PGN ---------------- */

test('SAN 消歧义：同列用横线号，不同列用列名', () => {
  const rank = gameFrom('4k3/8/8/8/8/1N6/8/1N2K3 w - - 0 1');
  const toD2 = generateMoves(rank)
    .filter((m) => m.to === squareIndex('d2') && m.piece.toLowerCase() === 'n');
  const sans = toD2.map((m) => toSAN(rank, m)).sort();
  assert.deepEqual(sans, ['N1d2', 'N3d2']);

  const file = gameFrom('K3k3/8/8/8/8/8/8/R6R w - - 0 1');
  const toD1 = generateMoves(file).filter((m) => m.to === squareIndex('d1'));
  assert.deepEqual(toD1.map((m) => toSAN(file, m)).sort(), ['Rad1', 'Rhd1']);
});

test('SAN 记录吃子、将军与将死', () => {
  let g = createGame();
  g = playLine(g, 'e4 e5 Bc4 Nc6 Qh5 Nf6');
  const mateMove = generateMoves(g).find((m) => m.to === squareIndex('f7'));
  assert.equal(toSAN(g, mateMove), 'Qxf7#');
});

test('PGN：头信息、回合编号与结果', () => {
  const g = playLine(createGame(), 'e4 e5 Nf3 Nc6 Bc4 Bc5');
  const pgn = toPGN(g, { date: '2026.12.04' });
  assert.match(pgn, /\[Event "Casual Game"\]/);
  assert.match(pgn, /\[Date "2026\.12\.04"\]/);
  assert.match(pgn, /\[Result "\*"\]/);
  assert.match(pgn, /1\. e4 e5 2\. Nf3 Nc6 3\. Bc4 Bc5/);

  const done = play(play(play(createGame(), 'f3'), 'e5'), 'g4');
  const mated = play(done, 'Qh4#');
  const final = toPGN(mated);
  assert.match(final, /\[Result "0-1"\]/);
  assert.match(final, /Qh4# 0-1/);
});

test('结果字符串与 FEN 输出', () => {
  assert.equal(resultString(null), '*');
  assert.equal(resultString({ winner: WHITE }), '1-0');
  assert.equal(resultString({ winner: BLACK }), '0-1');
  assert.equal(resultString({ winner: null }), '1/2-1/2');

  const board = parseFEN(START_FEN).board;
  assert.equal(boardToFEN(board, { turn: WHITE }), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1');
});

test('同一局面不同轮次算不同指纹', () => {
  const a = parseFEN(START_FEN);
  const b = parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1');
  assert.notEqual(positionKey(a), positionKey(b));
});

test('六十一步以内的长局不会误判为和棋', () => {
  let g = createGame();
  g = playLine(g, 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8');
  assert.equal(g.result.reason, 'repetition');
  /* 换一条不重复的线，局面继续 */
  let h = createGame();
  h = playLine(h, 'e4 e5 Nf3 Nc6 Bb5 a6');
  assert.equal(h.result, null);
  assert.equal(h.moves.length, 6);
});

test('applyMove 不校验合法性，但会正确轮转回合', () => {
  const g = createGame();
  const move = movesFrom(g, squareIndex('e2'))[0];
  const next = applyMove(g, move);
  assert.equal(next.turn, BLACK);
  assert.equal(next.fullmove, 1);
  assert.equal(next.halfmove, 0);
});

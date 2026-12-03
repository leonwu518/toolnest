/**
 * 中国象棋记谱与局面序列化
 *
 * 记谱采用中文纵式记法：
 *   炮二平五 / 马8进7 / 车9进1
 * 规则：
 *   - 红方用汉字数字（一二三四五六七八九），黑方用阿拉伯数字（1-9）
 *   - 红方路数从右往左数（红方视角），黑方路数从右往左数（黑方视角）
 *   - 进/退：车炮兵将帅按步数，马相仕按目标路数
 *   - 平：目标路数
 *   - 同一路有两个同类棋子时用「前/后」区分
 *
 * 局面序列化用 FEN-like 字符串（行列展开 + 当前行棋方），可复制复盘。
 */

import {
  WIDTH, HEIGHT, idx, sideOf, typeOf, RED, BLACK, opposite,
} from './rules.js';

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const NAME = {
  K: { red: '帅', black: '将' },
  A: { red: '仕', black: '士' },
  B: { red: '相', black: '象' },
  N: { red: '马', black: '马' },
  R: { red: '车', black: '车' },
  C: { red: '炮', black: '炮' },
  P: { red: '兵', black: '卒' },
};

/** 把列号转成某一方的"路数"：红方从右往左，黑方从右往左（镜像） */
function fileNumber(x, side) {
  return side === RED ? WIDTH - x : x + 1;
}

function numberText(n, side) {
  return side === RED ? CN_NUM[n - 1] : String(n);
}

/**
 * 判断同方同类型的棋子中，(x,y) 这枚是否需要用 前/后 标注，
 * 以及它排第几。返回 'front' | 'back' | null。
 * 前后判断按行棋方向：红方 y 小者在前，黑方 y 大者在前。
 */
function columnDisambiguation(board, x, y, side, type) {
  const same = [];
  for (let yy = 0; yy < HEIGHT; yy += 1) {
    const p = board[idx(x, yy)];
    if (p && sideOf(p) === side && typeOf(p) === type) same.push(yy);
  }
  if (same.length !== 2) return null; // 只处理两个同类同路的常见情形
  same.sort((a, b) => (side === RED ? a - b : b - a));
  if (y === same[0]) return 'front';
  if (y === same[1]) return 'back';
  return null;
}

/** 格式化一步棋为中文记法字符串 */
export function formatMove(board, move) {
  const { from, to } = move;
  const piece = move.piece || board[idx(from.x, from.y)];
  if (!piece) return '';
  const side = sideOf(piece);
  const type = typeOf(piece);
  const name = NAME[type] ? NAME[type][side] : type;

  const dis = columnDisambiguation(board, from.x, from.y, side, type);
  const fromLabel = dis === 'front' ? '前' + name
    : dis === 'back' ? '后' + name
      : name + numberText(fileNumber(from.x, side), side);

  const targetFile = fileNumber(to.x, side);
  const forwardDelta = side === RED ? from.y - to.y : to.y - from.y;

  if (from.y === to.y) {
    return `${fromLabel}平${numberText(targetFile, side)}`;
  }
  const verb = forwardDelta > 0 ? '进' : '退';
  // 马、相/象、仕/士：进退记目标路数；车、炮、兵卒、将帅：记步数
  const stepsOrFile = ['N', 'B', 'A'].includes(type)
    ? numberText(targetFile, side)
    : numberText(Math.abs(forwardDelta), side);
  return `${fromLabel}${verb}${stepsOrFile}`;
}

/** 把一步棋转成坐标式记法，如 e9e8（列 a-i，行 0-9），利于程序核对 */
export function formatMoveCoord(move) {
  const c = (x) => String.fromCharCode(97 + x);
  return `${c(move.from.x)}${move.from.y}${c(move.to.x)}${move.to.y}`;
}

/** 序列化局面：每行 9 格，空格用连续数字表示，末尾跟 w(红行棋)/b(黑行棋) */
export function serializePosition(board, turn = RED) {
  const rows = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    let row = '';
    let empty = 0;
    for (let x = 0; x < WIDTH; x += 1) {
      const p = board[idx(x, y)];
      if (!p) empty += 1;
      else {
        if (empty) { row += empty; empty = 0; }
        row += p;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join('/')} ${turn === RED ? 'w' : 'b'}`;
}

/** formatMoveCoord 的反向解析，用于从坐标串还原 from/to */
export function parseCoordMove(str) {
  const m = /^([a-i])(\d)([a-i])(\d)$/.exec(String(str || '').trim());
  if (!m) return null;
  return {
    from: { x: m[1].charCodeAt(0) - 97, y: Number(m[2]) },
    to: { x: m[3].charCodeAt(0) - 97, y: Number(m[4]) },
  };
}

export { opposite };

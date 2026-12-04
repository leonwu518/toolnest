/**
 * 数目引擎（纯函数）
 *
 * 中国规则（数子法 / area scoring）
 *   一方得分 = 棋盘上活子数 + 围住的空点数；提子不计分。
 *   黑贴 7.5 目（贴目加在白方）。
 *
 * 日本规则（数目法 / territory scoring）
 *   一方得分 = 围住的空点数 + 提掉的对方棋子数 + 对方死子数；活子本身不计分。
 *   黑贴 6.5 目（贴目加在白方）。
 *
 * 两种规则的差别不是「小数点点在哪」，而是「棋子算不算分、提子算不算分」：
 * 同一盘棋用两种规则点，结果可能相差好几目。UI 必须同时显示规则名，
 * 这里也把每一行的构成全部返回，不做「只给一个总分」的黑盒。
 *
 * 局限（会在页面免责声明中写明）：
 *   - 双活（seki）中双方共有的气，按「被两色包围即为单官」处理；
 *   - 死子由双方在终局确认阶段手动标记，不做自动死活判断。
 */

import { BLACK, WHITE, EMPTY, neighbors } from './rules.js';

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * 计算当前局面的归属图与得分。
 * dead 为被标记为死子的索引集合（终局确认阶段由玩家点击产生）。
 */
export function scorePosition(board, size, {
  ruleset = 'chinese',
  komi = 7.5,
  captures = {},
  dead = new Set(),
} = {}) {
  const cells = size * size;
  const work = board.slice();
  for (const i of dead) {
    if (i >= 0 && i < cells) work[i] = EMPTY;
  }

  /* 空区归属：洪水填充，记录这块空区贴着哪些颜色。
   * 只贴一种颜色 → 该方地盘；贴两种颜色 → 单官（中立）。 */
  const owner = new Int8Array(cells); // 0 未定，1 黑，2 白，-1 单官
  const visited = new Uint8Array(cells);
  let neutral = 0;

  for (let start = 0; start < cells; start += 1) {
    if (work[start] !== EMPTY || visited[start]) continue;

    const region = [];
    const borders = new Set();
    const stack = [start];
    visited[start] = 1;

    while (stack.length) {
      const i = stack.pop();
      region.push(i);
      for (const n of neighbors(size, i)) {
        const v = work[n];
        if (v === EMPTY) {
          if (!visited[n]) {
            visited[n] = 1;
            stack.push(n);
          }
        } else {
          borders.add(v);
        }
      }
    }

    if (borders.size === 1) {
      const color = borders.values().next().value;
      for (const i of region) owner[i] = color;
    } else {
      for (const i of region) owner[i] = -1;
      neutral += region.length;
    }
  }

  let blackStones = 0;
  let whiteStones = 0;
  let blackTerritory = 0;
  let whiteTerritory = 0;

  for (let i = 0; i < cells; i += 1) {
    const v = work[i];
    if (v === BLACK) blackStones += 1;
    else if (v === WHITE) whiteStones += 1;
    else if (owner[i] === BLACK) blackTerritory += 1;
    else if (owner[i] === WHITE) whiteTerritory += 1;
  }

  let deadBlack = 0;
  let deadWhite = 0;
  for (const i of dead) {
    if (board[i] === BLACK) deadBlack += 1;
    else if (board[i] === WHITE) deadWhite += 1;
  }

  const blackCaptured = captures[BLACK] || 0;
  const whiteCaptured = captures[WHITE] || 0;

  let black;
  let white;

  if (ruleset === 'japanese') {
    /* 数目法：围空 + 提子；标记为死子的棋子算对方的俘虏 */
    const blackPrisoners = blackCaptured + deadWhite;
    const whitePrisoners = whiteCaptured + deadBlack;
    black = {
      stones: blackStones,
      territory: blackTerritory,
      prisoners: blackPrisoners,
      total: round1(blackTerritory + blackPrisoners),
    };
    white = {
      stones: whiteStones,
      territory: whiteTerritory,
      prisoners: whitePrisoners,
      total: round1(whiteTerritory + whitePrisoners + komi),
    };
  } else {
    /* 数子法：活子 + 围空；提子只作为过程信息，不计入总分 */
    black = {
      stones: blackStones,
      territory: blackTerritory,
      prisoners: blackCaptured,
      total: round1(blackStones + blackTerritory),
    };
    white = {
      stones: whiteStones,
      territory: whiteTerritory,
      prisoners: whiteCaptured,
      total: round1(whiteStones + whiteTerritory + komi),
    };
  }

  const diff = round1(black.total - white.total);
  const winner = diff > 0 ? BLACK : diff < 0 ? WHITE : 0;

  return {
    ruleset,
    komi,
    black,
    white,
    neutral,
    owner,
    deadBlack,
    deadWhite,
    diff: Math.abs(diff),
    winner,
  };
}

/** 结果短句所需的原始数据；文案在 UI 层按语言拼 */
export function summarizeScore(score) {
  return {
    winner: score.winner,
    margin: score.diff,
    black: score.black.total,
    white: score.white.total,
    ruleset: score.ruleset,
    komi: score.komi,
  };
}

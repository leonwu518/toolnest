/**
 * 记谱：标准代数记谱（SAN）与 PGN 导出
 *
 * SAN 的难点是消歧义：同一类型的两个子都能走到同一个格子时，
 * 要先比列、再比行，必要时写完整坐标（Nbd2 / R1e2 / Qh4e1）。
 */

import {
  WHITE, BLACK, FILES, fileOf, rankOf, squareName, typeOf,
  generateMoves, applyMove, inCheck,
} from './rules.js';

const LETTER = { n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

export function toSAN(state, move) {
  let san;
  if (move.castle === 'k') {
    san = 'O-O';
  } else if (move.castle === 'q') {
    san = 'O-O-O';
  } else {
    const type = typeOf(move.piece);
    if (type === 'p') {
      san = move.captured
        ? `${FILES[fileOf(move.from)]}x${squareName(move.to)}`
        : squareName(move.to);
      if (move.promotion) san += `=${move.promotion.toUpperCase()}`;
    } else {
      san = LETTER[type];
      const rivals = generateMoves(state).filter((m) => m.to === move.to
        && m.from !== move.from
        && m.color === move.color
        && typeOf(m.piece) === type);
      if (rivals.length) {
        const sameFile = rivals.some((m) => fileOf(m.from) === fileOf(move.from));
        const sameRank = rivals.some((m) => rankOf(m.from) === rankOf(move.from));
        if (!sameFile) san += FILES[fileOf(move.from)];
        else if (!sameRank) san += String(rankOf(move.from));
        else san += squareName(move.from);
      }
      if (move.captured) san += 'x';
      san += squareName(move.to);
    }
  }

  const next = applyMove(state, move);
  if (inCheck(next, next.turn)) {
    san += generateMoves(next).length ? '+' : '#';
  }
  return san;
}

export function resultString(result) {
  if (!result) return '*';
  if (result.winner === WHITE) return '1-0';
  if (result.winner === BLACK) return '0-1';
  return '1/2-1/2';
}

function wrap(prefix, tokens, width = 80) {
  const lines = [];
  let line = prefix;
  for (const token of tokens) {
    if (line && line.length + 1 + token.length > width) {
      lines.push(line);
      line = token;
    } else {
      line = line ? `${line} ${token}` : token;
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

/** 走法列表 → PGN 棋谱正文（不含头信息） */
export function moveText(moves, result, startTurn = WHITE, startNumber = 1) {
  const tokens = [];
  let number = startNumber;
  for (let i = 0; i < moves.length; i += 1) {
    const move = moves[i];
    const whiteMove = (i % 2 === 0) === (startTurn === WHITE);
    if (whiteMove) tokens.push(`${number}.`);
    else if (i === 0) tokens.push(`${number}...`);
    tokens.push(move.san);
    if (!whiteMove) number += 1;
  }
  if (result && result !== '*') tokens.push(result);
  return wrap('', tokens);
}

export function toPGN(game, options = {}) {
  const {
    event = 'Casual Game',
    site = 'ToolWild',
    date,
    white = 'White',
    black = 'Black',
  } = options;
  const result = resultString(game.result);
  const day = date || new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
    `[Event "${event}"]`,
    `[Site "${site}"]`,
    `[Date "${day}"]`,
    `[Round "-"]`,
    `[White "${white}"]`,
    `[Black "${black}"]`,
    `[Result "${result}"]`,
  ];
  const body = moveText(game.moves, result, game.startTurn, game.startFullmove || 1);
  return `${headers.join('\n')}\n\n${body}\n`;
}

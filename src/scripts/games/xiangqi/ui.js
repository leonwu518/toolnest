/**
 * 中国象棋 UI 控制器
 *
 * 只读规则引擎产出的状态，把棋盘画成 SVG，并把点击/触控转成走子。
 * 不在这里写任何规则——合法性一律由 game.js / rules.js 判定。
 */

import { RED, BLACK, WIDTH, HEIGHT, idx } from './rules.js';
import {
  createGame, movesFrom, playMove, undo, restart, swapFirst, currentPosition, notationText,
} from './game.js';

// 棋盘像素布局：9 列 x 10 行交点，间距 52px，边距 26px
const GAP = 52;
const PAD = 26;
const BW = PAD * 2 + GAP * (WIDTH - 1); // 468
const BH = PAD * 2 + GAP * (HEIGHT - 1); // 520
const R = 23; // 棋子半径

const px = (x) => PAD + x * GAP;
const py = (y) => PAD + y * GAP;

const svgEl = (name, attrs = {}) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

const PIECE_CHAR = {
  K: { red: '帅', black: '将' }, A: { red: '仕', black: '士' },
  B: { red: '相', black: '象' }, N: { red: '马', black: '马' },
  R: { red: '车', black: '车' }, C: { red: '炮', black: '炮' },
  P: { red: '兵', black: '卒' },
};

export function initChessUI(root, ui) {
  const boardEl = root.querySelector('[data-role="board"]');
  const turnEl = root.querySelector('[data-role="turn"]');
  const turnText = root.querySelector('[data-role="turn-text"]');
  const checkEl = root.querySelector('[data-role="check"]');
  const hintEl = root.querySelector('[data-role="hint"]');
  const resultEl = root.querySelector('[data-role="result"]');
  const resultTitle = root.querySelector('[data-role="result-title"]');
  const resultText = root.querySelector('[data-role="result-text"]');
  let moveListEl = root.querySelector('[data-role="move-list"]');

  let game = createGame();
  let selected = null; // { x, y }
  let legalTargets = [];

  function drawStaticBoard() {
    boardEl.setAttribute('viewBox', `0 0 ${BW} ${BH + 36}`);
    boardEl.innerHTML = '';
    const g = svgEl('g');

    // 外框
    g.appendChild(svgEl('rect', {
      x: PAD - 12, y: PAD - 12, width: GAP * (WIDTH - 1) + 24, height: GAP * (HEIGHT - 1) + 24,
      fill: 'none', class: 'chess-line-strong',
    }));

    // 横线 10 条
    for (let y = 0; y < HEIGHT; y += 1) {
      g.appendChild(svgEl('line', {
        x1: px(0), y1: py(y), x2: px(WIDTH - 1), y2: py(y), class: 'chess-line',
      }));
    }
    // 竖线：左右边贯通，中间在楚河汉界断开
    for (let x = 0; x < WIDTH; x += 1) {
      if (x === 0 || x === WIDTH - 1) {
        g.appendChild(svgEl('line', {
          x1: px(x), y1: py(0), x2: px(x), y2: py(HEIGHT - 1), class: 'chess-line',
        }));
      } else {
        g.appendChild(svgEl('line', {
          x1: px(x), y1: py(0), x2: px(x), y2: py(4), class: 'chess-line',
        }));
        g.appendChild(svgEl('line', {
          x1: px(x), y1: py(5), x2: px(x), y2: py(HEIGHT - 1), class: 'chess-line',
        }));
      }
    }
    // 九宫斜线
    const palace = (x0, y0) => {
      g.appendChild(svgEl('line', { x1: px(x0), y1: py(y0), x2: px(x0 + 2), y2: py(y0 + 2), class: 'chess-palace' }));
      g.appendChild(svgEl('line', { x1: px(x0 + 2), y1: py(y0), x2: px(x0), y2: py(y0 + 2), class: 'chess-palace' }));
    };
    palace(3, 0);
    palace(3, 7);

    // 楚河汉界文字
    const riverY = (py(4) + py(5)) / 2 + 6;
    const left = svgEl('text', { x: px(1), y: riverY, class: 'chess-river-text' });
    left.textContent = '楚 河';
    const right = svgEl('text', { x: px(6), y: riverY, class: 'chess-river-text' });
    right.textContent = '漢 界';
    g.appendChild(left);
    g.appendChild(right);

    boardEl.appendChild(g);
  }

  function render() {
    // 清掉棋子与提示层（保留静态棋盘 g）
    boardEl.querySelectorAll('[data-role="pieces"], [data-role="hints"]').forEach((n) => n.remove());

    const hints = svgEl('g', { 'data-role': 'hints' });
    for (const m of legalTargets) {
      if (m.captured) {
        hints.appendChild(svgEl('circle', {
          cx: px(m.to.x), cy: py(m.to.y), r: R + 3, class: 'chess-hint-capture',
        }));
      } else {
        hints.appendChild(svgEl('circle', {
          cx: px(m.to.x), cy: py(m.to.y), r: 6, class: 'chess-hint',
          'data-x': m.to.x, 'data-y': m.to.y,
        }));
      }
    }
    boardEl.appendChild(hints);

    const pieces = svgEl('g', { 'data-role': 'pieces' });
    const last = game.moves.length ? game.moves[game.moves.length - 1] : null;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const p = game.board[idx(x, y)];
        if (!p) continue;
        const side = p === p.toUpperCase() ? 'red' : 'black';
        const type = p.toUpperCase();
        const isSel = selected && selected.x === x && selected.y === y;
        const isLast = last && ((last.to.x === x && last.to.y === y) || (last.from.x === x && last.from.y === y));
        const grp = svgEl('g', {
          class: `chess-piece ${side}${isSel ? ' is-selected' : ''}${isLast ? ' is-last' : ''}`,
          'data-x': x, 'data-y': y,
        });
        grp.appendChild(svgEl('circle', { cx: px(x), cy: py(y), r: R }));
        const txt = svgEl('text', { x: px(x), y: py(y) + 1 });
        txt.textContent = PIECE_CHAR[type] ? PIECE_CHAR[type][side] : type;
        grp.appendChild(txt);
        pieces.appendChild(grp);
      }
    }
    boardEl.appendChild(pieces);

    // 状态条
    const redTurn = game.turn === RED;
    turnEl.classList.toggle('is-black', !redTurn);
    turnText.textContent = redTurn ? ui.redToMove : ui.blackToMove;
    checkEl.hidden = game.status !== 'check';
    hintEl.textContent = selected ? '' : ui.selectPiece;

    // 结果
    if (game.result) {
      resultEl.hidden = false;
      const redWin = game.result.winner === RED;
      resultTitle.textContent = redWin ? ui.redWins : ui.blackWins;
      const reason = game.result.reason === 'checkmate' ? ui.byCheckmate : ui.byStalemate;
      resultText.textContent = `${ui.gameOver} · ${reason}`;
    } else {
      resultEl.hidden = true;
    }

    renderMoveList();
  }

  function renderMoveList() {
    if (!moveListEl) return;
    if (game.moves.length === 0) {
      moveListEl.innerHTML = `<div class="chess-empty">${ui.noMoves}</div>`;
      return;
    }
    let html = '';
    for (let i = 0; i < game.moves.length; i += 2) {
      const r = game.moves[i];
      const b = game.moves[i + 1];
      html += `<div class="chess-move-row"><span class="n">${i / 2 + 1}</span>`;
      html += `<span class="red">${escapeHtml(r.san)}</span>`;
      html += `<span class="black">${b ? escapeHtml(b.san) : ''}</span></div>`;
    }
    moveListEl.innerHTML = html;
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function clearSelection() {
    selected = null;
    legalTargets = [];
  }

  function onBoardClick(ev) {
    if (game.result) return;
    const target = ev.target.closest('[data-x]');
    if (!target) return;
    const x = Number(target.getAttribute('data-x'));
    const y = Number(target.getAttribute('data-y'));
    const isHint = target.classList.contains('chess-hint') || target.classList.contains('chess-hint-capture');

    if (isHint) {
      const next = playMove(game, selected, { x, y });
      if (next) game = next;
      clearSelection();
      render();
      return;
    }

    const piece = game.board[idx(x, y)];
    const side = piece ? (piece === piece.toUpperCase() ? RED : BLACK) : null;
    if (piece && side === game.turn) {
      selected = { x, y };
      legalTargets = movesFrom(game, x, y);
      render();
    } else if (selected) {
      clearSelection();
      render();
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  async function copyText(text, btn) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) ok = fallbackCopy(text);
    if (btn) {
      const old = btn.textContent;
      btn.textContent = ok ? ui.copied : ui.copyFailed;
      setTimeout(() => { btn.textContent = old; }, 1200);
    }
  }

  function onAction(ev) {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'undo') { game = undo(game); clearSelection(); render(); }
    else if (action === 'restart') { game = restart(game); clearSelection(); render(); }
    else if (action === 'swap') { game = swapFirst(game); clearSelection(); render(); }
    else if (action === 'copy-game') copyText(notationText(game), btn);
    else if (action === 'copy-position') copyText(currentPosition(game), btn);
  }

  drawStaticBoard();
  render();
  boardEl.addEventListener('click', onBoardClick);
  root.addEventListener('click', onAction);
}

/**
 * 中国象棋 UI 控制器
 *
 * 只读规则引擎产出的状态，把棋盘画成 SVG，并把点击/触控转成走子。
 * 不在这里写任何规则——合法性一律由 game.js / rules.js 判定；
 * 人机着法由 ai.js 产出，这里只负责调度与渲染。
 */

import { RED, BLACK, WIDTH, HEIGHT, idx, sideOf } from './rules.js';
import {
  createGame, movesFrom, playMove, undo, currentPosition, notationText,
} from './game.js';
import { chooseMove } from './ai.js';
import { createSoundKit, setHidden } from '../sound.js';

const STORE_SOUND = 'toolwild:xiangqi:sound';

// 棋盘像素布局：9 列 x 10 行交点
const GAP = 52;
const PAD = 26;
const BW = PAD * 2 + GAP * (WIDTH - 1); // 468
const BH = PAD * 2 + GAP * (HEIGHT - 1); // 520
const R = 23;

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

const PIECE_NAME = {
  K: 'king', A: 'advisor', B: 'elephant', N: 'horse',
  R: 'rook', C: 'cannon', P: 'pawn',
};

export function initChessUI(root, ui) {
  const boardEl = root.querySelector('[data-role="board"]');
  const boardWrap = root.querySelector('[data-role="board-wrap"]');
  const turnEl = root.querySelector('[data-role="turn"]');
  const turnText = root.querySelector('[data-role="turn-text"]');
  const checkEl = root.querySelector('[data-role="check"]');
  const hintEl = root.querySelector('[data-role="hint"]');
  const resultEl = root.querySelector('[data-role="result"]');
  const resultTitle = root.querySelector('[data-role="result-title"]');
  const resultText = root.querySelector('[data-role="result-text"]');
  const moveListEl = root.querySelector('[data-role="move-list"]');
  const moveCountEl = root.querySelector('[data-role="move-count"]');
  const toastEl = root.querySelector('[data-role="toast"]');
  const fsBtn = root.querySelector('[data-role="fs-btn"]');
  const fsText = root.querySelector('[data-role="fs-text"]');
  const soundBtn = root.querySelector('[data-role="sound-btn"]');
  const soundText = root.querySelector('[data-role="sound-text"]');
  const soundOnIcon = soundBtn && soundBtn.querySelector('.xq-icon-on');
  const soundOffIcon = soundBtn && soundBtn.querySelector('.xq-icon-off');
  const levelWrap = root.querySelector('[data-role="level-wrap"]');
  const sideWrap = root.querySelector('[data-role="side-wrap"]');
  const levelSelect = root.querySelector('[data-role="level"]');
  const sideSelect = root.querySelector('[data-role="side"]');
  const modeBtns = [...root.querySelectorAll('[data-mode]')];
  const topName = root.querySelector('[data-role="top-name"]');
  const bottomName = root.querySelector('[data-role="bottom-name"]');
  const topTag = root.querySelector('[data-role="top-tag"]');
  const bottomTag = root.querySelector('[data-role="bottom-tag"]');
  const topState = root.querySelector('[data-role="top-state"]');
  const bottomState = root.querySelector('[data-role="bottom-state"]');

  const state = {
    game: createGame(),
    mode: 'ai',
    level: 'normal',
    humanSide: RED,
    selected: null,
    targets: [],
    thinking: false,
  };

  /* ---------------- 音效 ---------------- */

  const sound = createSoundKit({ storageKey: STORE_SOUND });

  function syncSoundButton() {
    if (!soundBtn) return;
    const on = sound.enabled;
    const label = on ? ui.soundOn : ui.soundOff;
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', label);
    soundBtn.title = label;
    soundBtn.classList.toggle('is-muted', !on);
    if (soundText) soundText.textContent = label;
    setHidden(soundOnIcon, !on);
    setHidden(soundOffIcon, on);
  }

  /** 一手棋的声响：主线一个音，将军与终局延后让位，避免叠成一片。 */
  function cueForMove(game, entry) {
    if (!entry) return;
    if (entry.captured) sound.play('capture');
    else sound.play('place');

    if (game.result) {
      sound.play(game.result.reason === 'checkmate' ? 'win' : 'draw', { delay: 0.3 });
    } else if (game.status === 'check') {
      sound.play('check', { delay: 0.16 });
    }
  }

  let aiToken = 0;
  let toastTimer = 0;

  /* ---------------- 静态棋盘 ---------------- */

  function drawStaticBoard() {
    boardEl.setAttribute('viewBox', `0 0 ${BW} ${BH}`);
    boardEl.innerHTML = '';

    const defs = svgEl('defs');
    defs.innerHTML = `
      <linearGradient id="xqWood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f3ddb0"/>
        <stop offset=".45" stop-color="#ecd0a0"/>
        <stop offset="1" stop-color="#e0bf87"/>
      </linearGradient>
      <radialGradient id="xqGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#fff6df" stop-opacity=".65"/>
        <stop offset="1" stop-color="#fff6df" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="xqPieceFace" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffdf5"/>
        <stop offset=".55" stop-color="#f8eccd"/>
        <stop offset="1" stop-color="#e6cda0"/>
      </linearGradient>
      <pattern id="xqGrain" width="240" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-1.2)">
        <line x1="0" y1="3.5" x2="240" y2="3.5" stroke="#a9741f" stroke-opacity=".055" stroke-width="1.1"/>
      </pattern>
    `;
    boardEl.appendChild(defs);

    boardEl.appendChild(svgEl('rect', {
      x: 0, y: 0, width: BW, height: BH, rx: 14, fill: 'url(#xqWood)',
    }));
    boardEl.appendChild(svgEl('rect', {
      x: 0, y: 0, width: BW, height: BH, rx: 14, fill: 'url(#xqGrain)',
    }));

    const g = svgEl('g');

    // 双层外框
    g.appendChild(svgEl('rect', {
      x: PAD - 15, y: PAD - 15,
      width: GAP * (WIDTH - 1) + 30, height: GAP * (HEIGHT - 1) + 30,
      rx: 3, class: 'xq-frame',
    }));
    g.appendChild(svgEl('rect', {
      x: PAD - 11, y: PAD - 11,
      width: GAP * (WIDTH - 1) + 22, height: GAP * (HEIGHT - 1) + 22,
      rx: 2, class: 'xq-frame-inner',
    }));

    // 横线
    for (let y = 0; y < HEIGHT; y += 1) {
      g.appendChild(svgEl('line', {
        x1: px(0), y1: py(y), x2: px(WIDTH - 1), y2: py(y), class: 'xq-line',
      }));
    }
    // 竖线：左右贯通，中间在楚河汉界断开
    for (let x = 0; x < WIDTH; x += 1) {
      if (x === 0 || x === WIDTH - 1) {
        g.appendChild(svgEl('line', {
          x1: px(x), y1: py(0), x2: px(x), y2: py(HEIGHT - 1), class: 'xq-line',
        }));
      } else {
        g.appendChild(svgEl('line', { x1: px(x), y1: py(0), x2: px(x), y2: py(4), class: 'xq-line' }));
        g.appendChild(svgEl('line', { x1: px(x), y1: py(5), x2: px(x), y2: py(HEIGHT - 1), class: 'xq-line' }));
      }
    }
    // 九宫斜线
    const palace = (x0, y0) => {
      g.appendChild(svgEl('line', { x1: px(x0), y1: py(y0), x2: px(x0 + 2), y2: py(y0 + 2), class: 'xq-line' }));
      g.appendChild(svgEl('line', { x1: px(x0 + 2), y1: py(y0), x2: px(x0), y2: py(y0 + 2), class: 'xq-line' }));
    };
    palace(3, 0);
    palace(3, 7);

    g.appendChild(svgEl('text', {
      x: px(1.1), y: (py(4) + py(5)) / 2 + 8, class: 'xq-river',
    })).textContent = '楚 河';
    g.appendChild(svgEl('text', {
      x: px(5.2), y: (py(4) + py(5)) / 2 + 8, class: 'xq-river',
    })).textContent = '漢 界';

    boardEl.appendChild(g);
  }

  /* ---------------- 动态层 ---------------- */

  function renderPieces() {
    boardEl.querySelectorAll('[data-role="pieces"], [data-role="marks"], [data-role="hints"]').forEach((n) => n.remove());

    const marks = svgEl('g', { 'data-role': 'marks' });
    const last = state.game.moves.length ? state.game.moves[state.game.moves.length - 1] : null;
    if (last) {
      marks.appendChild(svgEl('rect', {
        x: px(last.from.x) - 7, y: py(last.from.y) - 7, width: 14, height: 14, rx: 3, class: 'xq-last-from',
      }));
      marks.appendChild(svgEl('rect', {
        x: px(last.to.x) - 7, y: py(last.to.y) - 7, width: 14, height: 14, rx: 3, class: 'xq-last-to',
      }));
    }
    boardEl.appendChild(marks);

    const hints = svgEl('g', { 'data-role': 'hints' });
    for (const m of state.targets) {
      if (m.captured) {
        hints.appendChild(svgEl('circle', {
          cx: px(m.to.x), cy: py(m.to.y), r: R + 3, class: 'xq-move-capture',
        }));
      } else {
        hints.appendChild(svgEl('circle', {
          cx: px(m.to.x), cy: py(m.to.y), r: 8, class: 'xq-move-dot',
        }));
      }
    }
    boardEl.appendChild(hints);

    const pieces = svgEl('g', { 'data-role': 'pieces' });
    const checkedKing = state.game.status === 'check' || state.game.status === 'checkmate'
      ? (state.game.turn === RED ? 'K' : 'k')
      : null;

    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const p = state.game.board[idx(x, y)];
        if (!p) continue;
        const side = sideOf(p);
        const type = p.toUpperCase();
        const isSel = state.selected && state.selected.x === x && state.selected.y === y;
        const isLast = last && (last.to.x === x && last.to.y === y);
        const isChecked = checkedKing === p;

        const grp = svgEl('g', {
          class: `xq-piece ${side}${isSel ? ' is-selected' : ''}${isLast ? ' is-last' : ''}${isChecked ? ' is-check' : ''}`,
          'data-x': x, 'data-y': y,
          role: 'button',
          'aria-label': `${side} ${PIECE_NAME[type] || type}`,
        });
        grp.appendChild(svgEl('circle', { cx: px(x), cy: py(y) + 2.5, r: R, class: 'xq-piece-shadow' }));
        grp.appendChild(svgEl('circle', { cx: px(x), cy: py(y), r: R, class: 'xq-piece-rim' }));
        grp.appendChild(svgEl('circle', { cx: px(x), cy: py(y), r: R - 1.2, class: 'xq-piece-disc' }));
        grp.appendChild(svgEl('circle', { cx: px(x), cy: py(y), r: R - 5.2, class: 'xq-piece-inner' }));
        const txt = svgEl('text', { x: px(x), y: py(y) + 1.6, class: 'xq-piece-char' });
        txt.textContent = PIECE_CHAR[type] ? PIECE_CHAR[type][side] : type;
        grp.appendChild(txt);
        pieces.appendChild(grp);
      }
    }
    boardEl.appendChild(pieces);
  }

  function renderPanels() {
    const g = state.game;
    const redTurn = g.turn === RED;
    turnEl.classList.toggle('is-black', !redTurn);
    checkEl.hidden = g.status !== 'check' && g.status !== 'checkmate';

    const aiTurn = isAiTurn();
    turnText.textContent = state.mode === 'ai' && !g.result
      ? (aiTurn ? ui.thinking : ui.yourTurn)
      : (redTurn ? ui.redToMove : ui.blackToMove);

    if (state.selected) {
      hintEl.textContent = state.targets.length
        ? ui.pickTarget.replace('{n}', String(state.targets.length))
        : ui.noMovesForPiece;
    } else {
      hintEl.textContent = state.mode === 'ai' && aiTurn ? ui.waitComputer : ui.selectPiece;
    }

    // 玩家行
    const humanTop = state.mode === 'ai' && state.humanSide === BLACK;
    const humanBottom = state.mode === 'ai' && state.humanSide === RED;
    topName.textContent = state.humanSide === BLACK ? (state.mode === 'ai' ? ui.you : ui.sideBlack) : ui.sideBlack;
    bottomName.textContent = state.humanSide === RED ? (state.mode === 'ai' ? ui.you : ui.sideRed) : ui.sideRed;
    topTag.hidden = !(state.mode === 'ai' && !humanTop);
    bottomTag.hidden = !(state.mode === 'ai' && !humanBottom);
    topTag.textContent = ui.computer;
    bottomTag.textContent = ui.computer;

    const aiSide = state.mode === 'ai' ? (state.humanSide === RED ? BLACK : RED) : null;
    topState.hidden = !(state.thinking && g.turn === BLACK && aiSide === BLACK);
    bottomState.hidden = !(state.thinking && g.turn === RED && aiSide === RED);

    // 结果
    if (g.result) {
      resultEl.hidden = false;
      const redWin = g.result.winner === RED;
      const humanWin = state.mode === 'ai' ? g.result.winner === state.humanSide : null;
      resultTitle.textContent = state.mode === 'ai'
        ? (humanWin ? ui.youWin : ui.youLose)
        : (redWin ? ui.redWins : ui.blackWins);
      const reason = g.result.reason === 'checkmate' ? ui.byCheckmate : ui.byStalemate;
      resultText.textContent = `${redWin ? ui.redWins : ui.blackWins} · ${reason}`;
    } else {
      resultEl.hidden = true;
    }

    renderMoveList();
  }

  function renderMoveList() {
    const moves = state.game.moves;
    const rounds = Math.ceil(moves.length / 2);
    moveCountEl.textContent = moves.length ? `${rounds} ${ui.movesUnit}` : ui.noMoves;
    if (moves.length === 0) {
      moveListEl.innerHTML = `<div class="xq-empty">${ui.noMoves}</div>`;
      return;
    }
    let html = '';
    for (let i = 0; i < moves.length; i += 2) {
      const r = moves[i];
      const b = moves[i + 1];
      html += `<div class="xq-move-row"><span class="n">${i / 2 + 1}</span>`;
      html += `<span class="red">${escapeHtml(r.san)}</span>`;
      html += `<span class="black">${b ? escapeHtml(b.san) : ''}</span></div>`;
    }
    moveListEl.innerHTML = html;
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  function render() {
    renderPieces();
    renderPanels();
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  /* ---------------- 交互 ---------------- */

  /** 屏幕坐标 → 最近棋盘交点（比让用户点中 12px 的小圆点可靠得多）。 */
  function pointFromEvent(ev) {
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const scale = Math.min(rect.width / BW, rect.height / BH);
    const offX = (rect.width - BW * scale) / 2;
    const offY = (rect.height - BH * scale) / 2;
    const sx = (ev.clientX - rect.left - offX) / scale;
    const sy = (ev.clientY - rect.top - offY) / scale;
    const x = Math.round((sx - PAD) / GAP);
    const y = Math.round((sy - PAD) / GAP);
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return null;
    const dx = sx - px(x);
    const dy = sy - py(y);
    if (Math.hypot(dx, dy) > GAP * 0.58) return null;
    return { x, y };
  }

  const isAiTurn = () => state.mode === 'ai'
    && !state.game.result
    && state.game.turn !== state.humanSide;

  function clearSelection() {
    state.selected = null;
    state.targets = [];
  }

  function commitMove(from, to) {
    const next = playMove(state.game, from, to);
    if (!next) {
      showToast(ui.illegalMove);
      clearSelection();
      render();
      return;
    }
    state.game = next;
    clearSelection();
    render();
    cueForMove(state.game, state.game.moves[state.game.moves.length - 1]);
    if (!state.game.result) scheduleAi();
  }

  function onBoardClick(ev) {
    if (state.game.result || state.thinking || isAiTurn()) return;
    const pt = pointFromEvent(ev);
    if (!pt) return;
    const { x, y } = pt;
    const piece = state.game.board[idx(x, y)];

    if (state.selected && state.targets.some((m) => m.to.x === x && m.to.y === y)) {
      commitMove(state.selected, { x, y });
      return;
    }

    if (piece && sideOf(piece) === state.game.turn) {
      if (state.selected && state.selected.x === x && state.selected.y === y) {
        clearSelection();
      } else {
        state.selected = { x, y };
        state.targets = movesFrom(state.game, x, y);
      }
      render();
      return;
    }

    if (state.selected) {
      clearSelection();
      render();
    }
  }

  /* ---------------- 人机调度 ---------------- */

  function scheduleAi() {
    if (!isAiTurn()) return;
    const token = ++aiToken;
    state.thinking = true;
    renderPanels();

    // 先让浏览器画出「思考中」，再开始同步搜索
    setTimeout(() => {
      if (token !== aiToken) return;
      let result = null;
      try {
        result = chooseMove(state.game.board, state.game.turn, { level: state.level });
      } catch (err) {
        console.error('[xiangqi] AI move failed', err);
        result = null;
      }
      if (token !== aiToken) return;
      state.thinking = false;
      if (result && result.move) {
        const next = playMove(state.game, result.move.from, result.move.to);
        if (next) state.game = next;
        else console.error('[xiangqi] AI move rejected', result.move);
        cueForMove(state.game, state.game.moves[state.game.moves.length - 1]);
      }
      clearSelection();
      render();
    }, 240);
  }

  function newGame() {
    aiToken += 1;
    state.thinking = false;
    // 象棋红先：人类执黑时由 AI 执红先行
    state.game = createGame(RED);
    clearSelection();
    render();
    if (isAiTurn()) scheduleAi();
  }

  function handleUndo() {
    aiToken += 1;
    state.thinking = false;
    if (!state.game.moves.length) return;

    // 至少撤一手；人机模式下继续撤到轮到人类，避免撤完停在 AI 回合
    let g = undo(state.game);
    if (state.mode === 'ai') {
      let guard = 0;
      while (g.moves.length > 0 && g.turn !== state.humanSide && guard < 3) {
        g = undo(g);
        guard += 1;
      }
    }
    state.game = g;
    clearSelection();
    render();
    sound.play('undo');
    // 人类执黑且撤到开局：仍由 AI 先行
    if (isAiTurn()) scheduleAi();
  }

  /* ---------------- 全屏 / 沉浸 ---------------- */

  function syncFullscreen() {
    const active = document.fullscreenElement === root || root.classList.contains('is-immersive');
    fsText.textContent = active ? ui.exitFullscreen : ui.fullscreen;
    fsBtn.setAttribute('aria-label', active ? ui.exitFullscreen : ui.fullscreen);
    fsBtn.classList.toggle('is-active', active);
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch (e) { /* ignore */ }
      return;
    }
    if (root.classList.contains('is-immersive')) {
      root.classList.remove('is-immersive');
      syncFullscreen();
      return;
    }
    if (typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen();
        syncFullscreen();
        return;
      } catch (e) { /* 降级为沉浸层 */ }
    }
    root.classList.add('is-immersive');
    syncFullscreen();
  }

  /* ---------------- 复制 ---------------- */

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
    if (ok) {
      const old = btn.textContent;
      btn.textContent = ui.copied;
      setTimeout(() => { btn.textContent = old; }, 1200);
    } else {
      showToast(ui.copyFailed);
    }
  }

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 1600);
  }

  /* ---------------- 事件 ---------------- */

  function onAction(ev) {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'sound') {
      const on = sound.toggle();
      syncSoundButton();
      if (on) sound.play('place');
      return;
    }
    if (action === 'undo') handleUndo();
    else if (action === 'restart') newGame();
    else if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'copy-game') copyText(notationText(state.game), btn);
    else if (action === 'copy-position') copyText(currentPosition(state.game), btn);
  }

  function setMode(mode) {
    if (state.mode === mode) return;
    state.mode = mode;
    modeBtns.forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-mode') === mode));
    levelWrap.hidden = mode !== 'ai';
    sideWrap.hidden = mode !== 'ai';
    newGame();
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.getAttribute('data-mode')));
  });

  levelSelect.addEventListener('change', () => {
    state.level = levelSelect.value;
  });

  sideSelect.addEventListener('change', () => {
    state.humanSide = sideSelect.value === 'black' ? BLACK : RED;
    newGame();
  });

  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && root.classList.contains('is-immersive')) {
      root.classList.remove('is-immersive');
      syncFullscreen();
    }
  });

  boardEl.addEventListener('click', onBoardClick);
  root.addEventListener('click', onAction);

  syncSoundButton();
  drawStaticBoard();
  levelWrap.hidden = false;
  sideWrap.hidden = false;
  render();
  syncFullscreen();
}

/**
 * 五子棋 UI 控制器
 *
 * 职责：把规则/状态机的结果画成 SVG，把点击与触控转成落子，调度 AI。
 * 规则判定一律在 rules.js / game.js，AI 在 ai.js（默认跑在 Web Worker 里）。
 */

import {
  SIZE, BLACK, WHITE, EMPTY, idx, pointName,
} from './rules.js';
import {
  createGame, playMove, undo,
} from './game.js';
import { chooseMove } from './ai.js';
import { setHidden } from '../sound.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STORE_SOUND = 'toolwild:gomoku:sound';

const svgEl = (name, attrs = {}) => {
  const el = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

export function initGomokuUI(root, ui) {
  const boardEl = root.querySelector('[data-role="board"]');
  const boardWrap = root.querySelector('[data-role="board-wrap"]');
  const stoneLayer = root.querySelector('[data-role="stone-layer"]');
  const lastLayer = root.querySelector('[data-role="last-layer"]');
  const winLayer = root.querySelector('[data-role="win-layer"]');
  const ghostLayer = root.querySelector('[data-role="ghost-layer"]');
  const turnEl = root.querySelector('[data-role="turn"]');
  const turnText = root.querySelector('[data-role="turn-text"]');
  const hintEl = root.querySelector('[data-role="hint"]');
  const resultEl = root.querySelector('[data-role="result"]');
  const resultTitle = root.querySelector('[data-role="result-title"]');
  const resultText = root.querySelector('[data-role="result-text"]');
  const moveListEl = root.querySelector('[data-role="move-list"]');
  const moveCountEl = root.querySelector('[data-role="move-count"]');
  const toastEl = root.querySelector('[data-role="toast"]');
  const liveEl = root.querySelector('[data-role="live"]');
  const levelWrap = root.querySelector('[data-role="level-wrap"]');
  const levelSelect = root.querySelector('[data-role="level"]');
  const modeBtns = [...root.querySelectorAll('[data-mode]')];
  const soundBtn = root.querySelector('[data-role="sound-btn"]');
  const soundText = root.querySelector('[data-role="sound-text"]');
  const soundOnIcon = soundBtn.querySelector('.gm-icon-on');
  const soundOffIcon = soundBtn.querySelector('.gm-icon-off');
  const fsBtn = root.querySelector('[data-role="fs-btn"]');
  const fsText = root.querySelector('[data-role="fs-text"]');

  const top = {
    row: root.querySelector('[data-role="top-player"]'),
    dot: root.querySelector('[data-role="top-dot"]'),
    name: root.querySelector('[data-role="top-name"]'),
    tag: root.querySelector('[data-role="top-tag"]'),
    state: root.querySelector('[data-role="top-state"]'),
  };
  const bottom = {
    row: root.querySelector('[data-role="bottom-player"]'),
    dot: root.querySelector('[data-role="bottom-dot"]'),
    name: root.querySelector('[data-role="bottom-name"]'),
    tag: root.querySelector('[data-role="bottom-tag"]'),
    state: root.querySelector('[data-role="bottom-state"]'),
  };

  const PAD = Number(boardEl.dataset.pad) || 32;
  const GAP = Number(boardEl.dataset.gap) || 38;
  const BOARD = PAD * 2 + GAP * (SIZE - 1);
  const R = GAP * 0.46;

  const px = (i) => PAD + i * GAP;

  const state = {
    game: createGame(BLACK),
    mode: 'ai',
    level: 'normal',
    humanSide: BLACK,
    pvpFirst: BLACK,
    thinking: false,
    sound: true,
    renderedMoves: -1,
  };

  let aiToken = 0;
  let requestId = 0;
  const pending = new Map();
  let toastTimer = 0;
  let audio = null;

  /* ---------------- 音效（Web Audio 合成，不使用外部素材） ---------------- */

  try {
    const saved = window.localStorage.getItem(STORE_SOUND);
    if (saved === '0') state.sound = false;
  } catch { /* 隐私模式下忽略 */ }

  function audioContext() {
    if (audio) {
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      return audio;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try { audio = new Ctor(); } catch { audio = null; }
    return audio;
  }

  function playPlaceSound(color) {
    if (!state.sound) return;
    const ctx = audioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const base = color === BLACK ? 392 : 494;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.6, t + 0.07);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.11, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  function syncSoundButton() {
    soundBtn.setAttribute('aria-pressed', state.sound ? 'true' : 'false');
    const label = state.sound ? ui.soundOn : ui.soundOff;
    soundBtn.setAttribute('aria-label', label);
    soundBtn.title = label;
    soundText.textContent = label;
    setHidden(soundOnIcon, !state.sound);
    setHidden(soundOffIcon, state.sound);
  }

  /* ---------------- AI 调度 ---------------- */

  let worker = null;
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (event) => {
      const data = event.data || {};
      const resolve = pending.get(data.id);
      if (!resolve) return;
      pending.delete(data.id);
      resolve(data.ok ? data : null);
    };
    worker.onerror = () => {
      worker = null;
      for (const resolve of pending.values()) resolve(null);
      pending.clear();
    };
  } catch {
    worker = null;
  }

  function askAI(board, player, level) {
    if (!worker) {
      return new Promise((resolve) => {
        window.setTimeout(() => resolve(chooseMove(board, player, { level })), 30);
      });
    }
    return new Promise((resolve) => {
      const id = ++requestId;
      pending.set(id, resolve);
      try {
        worker.postMessage({ id, board: Array.from(board), player, level });
      } catch {
        pending.delete(id);
        resolve(chooseMove(board, player, { level }));
        return;
      }
      // Worker 异常兜底：宁可主线程算一次，也不让棋局卡住
      window.setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        resolve(chooseMove(board, player, { level }));
      }, 6000);
    });
  }

  const isAiTurn = () => state.mode === 'ai'
    && !state.game.result
    && state.game.turn !== state.humanSide;

  async function runAI() {
    if (!isAiTurn() || state.thinking) return;
    state.thinking = true;
    const token = ++aiToken;
    render();

    const snapshot = state.game.board;
    const player = state.game.turn;
    const level = state.level;
    const result = await askAI(snapshot, player, level);

    if (token !== aiToken) return; // 期间悔棋/重开，丢弃结果
    state.thinking = false;

    let move = result && result.move ? result.move : null;
    if (!move) {
      // Worker 出错或超时：退回主线程算一次，绝不让棋局卡在「电脑思考中」
      try {
        const fallback = chooseMove(snapshot, player, { level });
        move = fallback && fallback.move ? fallback.move : null;
      } catch (err) {
        console.error('[gomoku] fallback AI failed', err);
      }
    }
    if (!move || !commit(move.x, move.y, { fromAI: true })) {
      render();
    }
  }

  /* ---------------- 落子与控制 ---------------- */

  function commit(x, y, opts = {}) {
    if (state.game.result) return false;
    if (state.game.board[idx(x, y)] !== EMPTY) return false;

    const next = playMove(state.game, x, y);
    if (!next) return false;

    state.game = next;
    if (!opts.silent) playPlaceSound(next.lastMove.color);
    render();

    if (next.result) {
      announceResult();
    } else {
      runAI();
    }
    return true;
  }

  function handleCell(x, y) {
    if (state.game.result) return;
    if (state.thinking) return;
    if (state.mode === 'ai' && state.game.turn !== state.humanSide) return;
    if (!commit(x, y)) toast(ui.illegalMove);
  }

  function handleUndo() {
    if (state.game.moves.length === 0) {
      toast(ui.undoEmpty);
      return;
    }
    aiToken += 1;
    state.thinking = false;

    let next = null;
    if (state.mode === 'ai') {
      // 人机：至少撤一步，并一直撤到轮到自己，避免撤完立刻又被 AI 走回去
      let cur = state.game;
      let guard = 0;
      do {
        const step = undo(cur);
        if (!step) break;
        cur = step;
        guard += 1;
      } while (cur.turn !== state.humanSide && guard < 4);
      next = cur === state.game ? null : cur;
    } else {
      next = undo(state.game);
    }

    if (!next) { toast(ui.undoEmpty); return; }
    state.game = next;
    render();
    runAI();
  }

  function resetGame(first = BLACK) {
    aiToken += 1;
    state.thinking = false;
    state.game = createGame(first);
    render();
    runAI();
  }

  function handleRestart() {
    resetGame(state.mode === 'ai' ? BLACK : state.pvpFirst);
  }

  function handleSwap() {
    if (state.mode === 'ai') {
      state.humanSide = state.humanSide === BLACK ? WHITE : BLACK;
      resetGame(BLACK);
      toast(state.humanSide === BLACK ? ui.youPlayBlack : ui.youPlayWhite);
    } else {
      state.pvpFirst = state.pvpFirst === BLACK ? WHITE : BLACK;
      resetGame(state.pvpFirst);
      toast(state.pvpFirst === BLACK ? ui.blackFirst : ui.whiteFirst);
    }
  }

  function setMode(mode) {
    if (state.mode === mode) return;
    state.mode = mode;
    modeBtns.forEach((b) => {
      const active = b.dataset.mode === mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    levelWrap.hidden = mode !== 'ai';
    resetGame(mode === 'ai' ? BLACK : state.pvpFirst);
  }

  /* ---------------- 渲染 ---------------- */

  function renderStones() {
    const moves = state.game.moves;
    const animate = moves.length === state.renderedMoves + 1;
    stoneLayer.textContent = '';
    moves.forEach((m, i) => {
      const cx = px(m.x);
      const cy = px(m.y);
      const g = svgEl('g', {
        class: `gm-stone is-${m.color === BLACK ? 'black' : 'white'}${animate && i === moves.length - 1 ? ' is-new' : ''}`,
      });
      g.appendChild(svgEl('circle', { class: 'gm-stone-shadow', cx, cy: cy + 2.2, r: R }));
      g.appendChild(svgEl('circle', { class: 'gm-stone-face', cx, cy, r: R }));
      stoneLayer.appendChild(g);
    });
    state.renderedMoves = moves.length;
  }

  function renderMarkers() {
    lastLayer.textContent = '';
    winLayer.textContent = '';

    const last = state.game.lastMove;
    const win = state.game.result && state.game.result.line;

    if (last && !win) {
      lastLayer.appendChild(svgEl('circle', {
        class: 'gm-last-ring', cx: px(last.x), cy: px(last.y), r: R + 2.4,
      }));
    }

    if (win && win.length >= 5) {
      const a = win[0];
      const b = win[win.length - 1];
      winLayer.appendChild(svgEl('line', {
        class: 'gm-win-line',
        x1: px(a[0]), y1: px(a[1]), x2: px(b[0]), y2: px(b[1]),
      }));
      for (const [x, y] of win) {
        winLayer.appendChild(svgEl('circle', {
          class: 'gm-win-ring', cx: px(x), cy: px(y), r: R + 2,
        }));
      }
    }
  }

  function renderStatus() {
    const g = state.game;
    const aiTurn = isAiTurn();
    let text;
    if (g.result) {
      text = resultHeadline(g.result);
    } else if (state.mode === 'ai') {
      text = aiTurn ? ui.thinking : ui.yourMove;
    } else {
      text = g.turn === BLACK ? ui.blackToMove : ui.whiteToMove;
    }
    turnText.textContent = text;
    const dotColor = g.result ? g.result.winner : g.turn;
    turnEl.classList.toggle('is-white', dotColor === WHITE);
    turnEl.classList.toggle('is-black', dotColor === BLACK);

    let hint = ui.hintPvp;
    if (g.result) hint = g.result.reason === 'draw' ? ui.drawText : ui.hintAfterWin;
    else if (state.mode === 'ai') hint = aiTurn ? ui.hintThinking : ui.hintYourTurn;
    hintEl.textContent = hint;

    boardEl.classList.toggle('is-busy', state.thinking);
    boardWrap.classList.toggle('is-locked', state.thinking || Boolean(g.result));
    boardEl.setAttribute('aria-busy', state.thinking ? 'true' : 'false');
  }

  function renderPlayers() {
    const g = state.game;
    const aiMode = state.mode === 'ai';
    const bottomColor = aiMode ? state.humanSide : BLACK;
    const topColor = bottomColor === BLACK ? WHITE : BLACK;

    const config = (side, color) => {
      const isComputer = aiMode && color !== state.humanSide;
      const name = aiMode
        ? (isComputer ? ui.computer : ui.you)
        : (color === BLACK ? ui.blackName : ui.whiteName);

      side.dot.classList.toggle('is-black', color === BLACK);
      side.dot.classList.toggle('is-white', color === WHITE);
      side.name.textContent = name;
      /* 名字已经写明 Computer，再挂一个标签只会重复 */
      side.tag.hidden = true;

      const active = !g.result && g.turn === color;
      side.row.classList.toggle('is-turn', active);
      side.state.hidden = !(isComputer && state.thinking);
      side.state.textContent = ui.thinking;
    };

    config(bottom, bottomColor);
    config(top, topColor);
  }

  function renderMoves() {
    const moves = state.game.moves;
    moveCountEl.textContent = moves.length
      ? ui.movesCount.replace('{n}', String(moves.length))
      : ui.noMoves;

    if (moves.length === 0) {
      moveListEl.innerHTML = `<div class="gm-empty">${ui.movesEmpty}</div>`;
      return;
    }

    const rows = [];
    for (let i = 0; i < moves.length; i += 2) {
      const a = moves[i];
      const b = moves[i + 1];
      const aLast = i === moves.length - 1 ? ' is-last' : '';
      const bLast = i + 1 === moves.length - 1 ? ' is-last' : '';
      rows.push(
        `<div class="gm-move-row"><span class="n">${i / 2 + 1}.</span>`
        + `<span class="b${aLast}">${a.name}</span>`
        + `<span class="w${bLast}">${b ? b.name : ''}</span></div>`,
      );
    }
    moveListEl.innerHTML = rows.join('');
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  function renderResult() {
    const g = state.game;
    if (!g.result) {
      resultEl.hidden = true;
      return;
    }
    resultTitle.textContent = resultHeadline(g.result);
    resultText.textContent = g.result.reason === 'draw' ? ui.drawText : ui.fiveInARow;
    resultEl.hidden = false;
  }

  function resultHeadline(result) {
    if (result.reason === 'draw') return ui.draw;
    if (state.mode === 'ai') return result.winner === state.humanSide ? ui.youWin : ui.youLose;
    return result.winner === BLACK ? ui.blackWins : ui.whiteWins;
  }

  function announceResult() {
    const text = `${resultHeadline(state.game.result)}. ${state.game.result.reason === 'draw' ? ui.drawText : ui.fiveInARow}`;
    liveEl.textContent = text;
  }

  function render() {
    renderStones();
    renderMarkers();
    renderStatus();
    renderPlayers();
    renderMoves();
    renderResult();
  }

  /* ---------------- 指针 ---------------- */

  function pointAt(clientX, clientY) {
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width) return null;
    const scale = rect.width / BOARD;
    const bx = (clientX - rect.left) / scale;
    const by = (clientY - rect.top) / scale;
    const gx = Math.round((bx - PAD) / GAP);
    const gy = Math.round((by - PAD) / GAP);
    if (gx < 0 || gx >= SIZE || gy < 0 || gy >= SIZE) return null;
    const dx = bx - px(gx);
    const dy = by - px(gy);
    if (Math.hypot(dx, dy) > GAP * 0.62) return null;
    return { x: gx, y: gy };
  }

  const ghost = svgEl('circle', { class: 'gm-ghost-stone', r: R, cx: -99, cy: -99 });
  ghost.style.opacity = '0';
  ghostLayer.appendChild(ghost);

  function canPlay() {
    if (state.game.result || state.thinking) return false;
    if (state.mode === 'ai' && state.game.turn !== state.humanSide) return false;
    return true;
  }

  boardEl.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    if (!canPlay()) { ghost.style.opacity = '0'; return; }
    const p = pointAt(event.clientX, event.clientY);
    if (!p || state.game.board[idx(p.x, p.y)] !== EMPTY) {
      ghost.style.opacity = '0';
      return;
    }
    ghost.setAttribute('cx', px(p.x));
    ghost.setAttribute('cy', px(p.y));
    ghost.setAttribute('class', `gm-ghost-stone is-${state.game.turn === BLACK ? 'black' : 'white'}`);
    ghost.style.opacity = '0.34';
  });

  boardEl.addEventListener('pointerleave', () => { ghost.style.opacity = '0'; });

  boardEl.addEventListener('click', (event) => {
    ghost.style.opacity = '0';
    if (!canPlay()) return;
    const p = pointAt(event.clientX, event.clientY);
    if (!p) return;
    handleCell(p.x, p.y);
  });

  /* ---------------- 按钮 ---------------- */

  root.querySelectorAll('[data-action="restart"], [data-action="restart-game"]').forEach((btn) => {
    btn.addEventListener('click', handleRestart);
  });
  root.querySelector('[data-action="undo"]').addEventListener('click', handleUndo);
  root.querySelector('[data-action="swap"]').addEventListener('click', handleSwap);

  root.querySelector('[data-action="copy"]').addEventListener('click', async () => {
    if (!state.game.moves.length) { toast(ui.undoEmpty); return; }
    const lines = [];
    for (let i = 0; i < state.game.moves.length; i += 2) {
      const a = state.game.moves[i];
      const b = state.game.moves[i + 1];
      lines.push(`${i / 2 + 1}. ${a.name}${b ? ` ${b.name}` : ''}`);
    }
    const text = `${ui.movesTitle}\n${lines.join('\n')}`;
    const ok = await copyText(text);
    toast(ok ? ui.copied : ui.copyFailed);
  });

  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    try { window.localStorage.setItem(STORE_SOUND, state.sound ? '1' : '0'); } catch { /* 忽略 */ }
    syncSoundButton();
    if (state.sound) playPlaceSound(BLACK);
  });

  levelSelect.addEventListener('change', () => {
    state.level = levelSelect.value;
  });

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  /* 全屏：iOS 无 Fullscreen API 时退化为沉浸层 */
  function setFsLabel(active) {
    fsText.textContent = active ? ui.exitFullscreen : ui.fullscreen;
    fsBtn.setAttribute('aria-label', active ? ui.exitFullscreen : ui.fullscreen);
    fsBtn.title = active ? ui.exitFullscreen : ui.fullscreen;
  }

  function toggleImmersive() {
    const on = root.classList.toggle('is-immersive');
    document.documentElement.style.overflow = on ? 'hidden' : '';
    setFsLabel(on);
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (root.classList.contains('is-immersive')) { toggleImmersive(); return; }
    if (typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen();
        return;
      } catch { /* 继续走沉浸层 */ }
    }
    toggleImmersive();
  }

  fsBtn.addEventListener('click', () => { toggleFullscreen(); });
  document.addEventListener('fullscreenchange', () => {
    setFsLabel(Boolean(document.fullscreenElement));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.classList.contains('is-immersive')) toggleImmersive();
  });

  /* ---------------- 工具 ---------------- */

  function toast(message) {
    if (!message) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 1800);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* 继续降级 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  /* ---------------- 启动 ---------------- */

  syncSoundButton();
  levelWrap.hidden = false;
  render();
  runAI();
}

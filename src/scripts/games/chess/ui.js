/**
 * 国际象棋 UI 控制器
 *
 * 只做三件事：把局面画成 SVG、把点击换算成格子、把规则拒绝翻成提示。
 * 规则在 rules.js，对局流程在 game.js，记谱在 notation.js。
 */

import {
  WHITE, BLACK, FILES, PROMOTION_TYPES, squareName, fileOf, rankOf,
  colorOf, typeOf, inCheck, opposite,
} from './rules.js';
import {
  createGame, playMove, undo, resign, movesFromSquare, gamePGN,
} from './game.js';
import { createSoundKit, setHidden } from '../sound.js';

const NS = 'http://www.w3.org/2000/svg';
const STORE = 'toolwild:chess:settings';
const STORE_SOUND = 'toolwild:chess:sound';
const SQ = 100;
const MARGIN = 40;
const BOARD = SQ * 8;
const VIEW = BOARD + MARGIN * 2;

const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const svgEl = (name, attrs = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
};

export function initChessUI(root, ui) {
  const boardEl = root.querySelector('[data-role="board"]');
  const squaresLayer = root.querySelector('[data-role="squares"]');
  const hintsLayer = root.querySelector('[data-role="hints"]');
  const piecesLayer = root.querySelector('[data-role="pieces"]');

  const turnDot = root.querySelector('[data-role="turn-dot"]');
  const turnText = root.querySelector('[data-role="turn-text"]');
  const hintEl = root.querySelector('[data-role="hint"]');
  const moveCountEl = root.querySelector('[data-role="move-count"]');
  const checkNote = root.querySelector('[data-role="check-note"]');
  const plyCount = root.querySelector('[data-role="ply-count"]');

  const moveListEl = root.querySelector('[data-role="move-list"]');

  const top = {
    name: root.querySelector('[data-role="name-top"]'),
    dot: root.querySelector('[data-role="dot-top"]'),
    tray: root.querySelector('[data-role="tray-top"]'),
    adv: root.querySelector('[data-role="adv-top"]'),
    row: root.querySelector('[data-role="player-top"]'),
  };
  const bottom = {
    name: root.querySelector('[data-role="name-bottom"]'),
    dot: root.querySelector('[data-role="dot-bottom"]'),
    tray: root.querySelector('[data-role="tray-bottom"]'),
    adv: root.querySelector('[data-role="adv-bottom"]'),
    row: root.querySelector('[data-role="player-bottom"]'),
  };

  const promoEl = root.querySelector('[data-role="promo"]');
  const promoBtns = [...root.querySelectorAll('[data-promo]')];

  const undoBtn = root.querySelector('[data-action="undo"]');
  const resignBtn = root.querySelector('[data-action="resign"]');
  const flipBtn = root.querySelector('[data-action="flip"]');
  const toastEl = root.querySelector('[data-role="toast"]');
  const liveEl = root.querySelector('[data-role="live"]');
  const fsBtn = root.querySelector('[data-role="fs-btn"]');
  const fsText = root.querySelector('[data-role="fs-text"]');
  const soundBtn = root.querySelector('[data-role="sound-btn"]');
  const soundText = root.querySelector('[data-role="sound-text"]');
  const soundOnIcon = soundBtn.querySelector('.ch-icon-on');
  const soundOffIcon = soundBtn.querySelector('.ch-icon-off');

  /* ---------------- 设置 ---------------- */

  const settings = { flip: false };
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE) || '{}');
    settings.flip = Boolean(saved.flip);
  } catch { /* 隐私模式：用默认值 */ }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORE, JSON.stringify(settings));
    } catch { /* 忽略 */ }
  }

  /* ---------------- 状态 ---------------- */

  const state = {
    game: createGame(),
    selected: null,
    pending: null,
    renderedFlip: null,
  };

  let squareEls = [];
  let toastTimer = 0;
  let resignArmedAt = 0;
  let restartArmedAt = 0;

  const colorName = (color) => (color === WHITE ? ui.white : ui.black);
  const opponentName = (color) => colorName(opposite(color));

  /* ---------------- 坐标换算 ---------------- */

  /* 显示坐标：翻转后上下左右都镜像，白方永远在下方（默认） */
  function displayOf(index) {
    const row = index >> 3;
    const col = index & 7;
    return settings.flip ? { row: 7 - row, col: 7 - col } : { row, col };
  }

  function indexOfDisplay(row, col) {
    return settings.flip ? (7 - row) * 8 + (7 - col) : row * 8 + col;
  }

  /* ---------------- 绘制：格子与坐标 ---------------- */

  function drawSquares() {
    const frag = document.createDocumentFragment();
    squareEls = new Array(64);

    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const index = indexOfDisplay(row, col);
        const light = (row + col) % 2 === 0;
        const rect = svgEl('rect', {
          class: `ch-sq ${light ? 'is-light' : 'is-dark'}`,
          x: MARGIN + col * SQ,
          y: MARGIN + row * SQ,
          width: SQ,
          height: SQ,
          'data-sq': squareName(index),
        });
        squareEls[index] = rect;
        frag.appendChild(rect);
      }
    }

    /* 坐标放在棋盘外的窄边上，避免被棋子压住 */
    for (let col = 0; col < 8; col += 1) {
      const index = indexOfDisplay(7, col);
      const text = svgEl('text', {
        class: 'ch-coord',
        x: MARGIN + col * SQ + SQ / 2,
        y: MARGIN + BOARD + 25,
        'font-size': 21,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
      });
      text.textContent = FILES[fileOf(index)];
      frag.appendChild(text);
    }
    for (let row = 0; row < 8; row += 1) {
      const index = indexOfDisplay(row, 0);
      const text = svgEl('text', {
        class: 'ch-coord',
        x: MARGIN - 15,
        y: MARGIN + row * SQ + SQ / 2,
        'font-size': 21,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
      });
      text.textContent = String(rankOf(index));
      frag.appendChild(text);
    }

    squaresLayer.replaceChildren(frag);
    state.renderedFlip = settings.flip;
  }

  /* ---------------- 绘制：棋子 ---------------- */

  function renderPieces() {
    const g = state.game;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 64; i += 1) {
      const piece = g.board[i];
      if (!piece) continue;
      const { row, col } = displayOf(i);
      const text = svgEl('text', {
        class: `ch-piece is-${colorOf(piece) === WHITE ? 'w' : 'b'}`,
        x: MARGIN + col * SQ + SQ / 2,
        y: MARGIN + row * SQ + SQ / 2,
        'font-size': 80,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'data-sq': squareName(i),
        'data-piece': piece,
      });
      text.textContent = GLYPH[typeOf(piece)];
      frag.appendChild(text);
    }
    piecesLayer.replaceChildren(frag);
  }

  /* ---------------- 绘制：标记与落点 ---------------- */

  function clearMarks() {
    for (const el of squareEls) {
      if (el) el.classList.remove('is-last', 'is-selected', 'is-check');
    }
  }

  function markSquare(index, cls) {
    const el = squareEls[index];
    if (el) el.classList.add(cls);
  }

  function renderMarks() {
    const g = state.game;
    clearMarks();

    const last = g.moves[g.moves.length - 1];
    if (last) {
      markSquare(last.from, 'is-last');
      markSquare(last.to, 'is-last');
    }
    if (state.selected !== null) markSquare(state.selected, 'is-selected');

    /* 被将死的那一手也要把王标红，否则终局画面看不出怎么输的 */
    const showCheck = inCheck(g, g.turn) && (!g.result || g.result.reason === 'checkmate');
    if (showCheck) {
      const king = g.board.indexOf(g.turn === WHITE ? 'K' : 'k');
      if (king >= 0) markSquare(king, 'is-check');
    }
  }

  function renderHints() {
    const g = state.game;
    const frag = document.createDocumentFragment();
    if (state.selected !== null && !g.result && !state.pending) {
      for (const move of movesFromSquare(g, state.selected)) {
        const { row, col } = displayOf(move.to);
        if (move.captured) {
          frag.appendChild(svgEl('circle', {
            class: 'ch-hint-capture',
            cx: MARGIN + col * SQ + SQ / 2,
            cy: MARGIN + row * SQ + SQ / 2,
            r: SQ * 0.43,
          }));
        } else {
          frag.appendChild(svgEl('circle', {
            class: 'ch-hint-dot',
            cx: MARGIN + col * SQ + SQ / 2,
            cy: MARGIN + row * SQ + SQ / 2,
            r: SQ * 0.13,
          }));
        }
      }
    }
    hintsLayer.replaceChildren(frag);
  }

  /* ---------------- 绘制：状态 ---------------- */

  function resultText(result) {
    if (!result) return '';
    const winner = result.winner ? colorName(result.winner) : '';
    switch (result.reason) {
      case 'checkmate': return ui.resultCheckmate.replace('{name}', winner);
      case 'stalemate': return ui.resultStalemate;
      case 'repetition': return ui.resultRepetition;
      case 'fifty': return ui.resultFifty;
      case 'material': return ui.resultMaterial;
      case 'resign':
        return ui.resultResign
          .replace('{name}', opponentName(result.winner))
          .replace('{winner}', winner);
      default: return ui.resultDraw;
    }
  }

  function renderStatus() {
    const g = state.game;
    if (g.result) {
      turnText.textContent = resultText(g.result);
      hintEl.textContent = ui.hintFinished;
    } else if (inCheck(g, g.turn)) {
      turnText.textContent = g.turn === WHITE ? ui.checkWhite : ui.checkBlack;
      hintEl.textContent = ui.hintCheck;
    } else {
      turnText.textContent = g.turn === WHITE ? ui.turnWhite : ui.turnBlack;
      if (state.selected !== null) hintEl.textContent = ui.hintSelected;
      else hintEl.textContent = g.moves.length ? ui.hintPlay : ui.hintStart;
    }

    turnDot.classList.toggle('is-w', !g.result && g.turn === WHITE);
    turnDot.classList.toggle('is-b', !g.result && g.turn === BLACK);
    turnDot.classList.toggle('is-none', Boolean(g.result && !g.result.winner));
    boardEl.classList.toggle('is-locked', Boolean(g.result));

    const count = g.moves.length;
    moveCountEl.textContent = count ? ui.movesCount.replace('{n}', String(count)) : ui.noMoves;
    checkNote.hidden = Boolean(g.result) || !inCheck(g, g.turn);
  }

  /* ---------------- 绘制：双方与吃子 ---------------- */

  function capturedBy(color) {
    const list = [];
    for (const move of state.game.moves) {
      if (move.captured && move.color === color) list.push(move.captured);
    }
    return list.sort((a, b) => VALUE[typeOf(b)] - VALUE[typeOf(a)]);
  }

  function materialDiff() {
    let diff = 0;
    for (const move of state.game.moves) {
      if (!move.captured) continue;
      const value = VALUE[typeOf(move.captured)];
      diff += move.color === WHITE ? value : -value;
    }
    return diff;
  }

  function fillPlayer(slot, color, diff) {
    slot.name.textContent = colorName(color);
    slot.dot.classList.toggle('is-w', color === WHITE);
    slot.dot.classList.toggle('is-b', color === BLACK);
    slot.row.classList.toggle('is-turn', !state.game.result && state.game.turn === color);

    const taken = capturedBy(color);
    slot.tray.replaceChildren();
    for (const piece of taken) {
      const span = document.createElement('span');
      span.className = `ch-taken is-${colorOf(piece) === WHITE ? 'w' : 'b'}`;
      span.textContent = GLYPH[typeOf(piece)];
      slot.tray.appendChild(span);
    }

    const gain = color === WHITE ? diff : -diff;
    slot.adv.textContent = gain > 0 ? `+${gain}` : '';
  }

  function renderPlayers() {
    const diff = materialDiff();
    const topColor = settings.flip ? WHITE : BLACK;
    const bottomColor = settings.flip ? BLACK : WHITE;
    fillPlayer(top, topColor, diff);
    fillPlayer(bottom, bottomColor, diff);
  }

  /* ---------------- 绘制：棋谱 ---------------- */

  function renderMoves() {
    const moves = state.game.moves;
    plyCount.textContent = moves.length
      ? ui.movesCount.replace('{n}', String(moves.length))
      : ui.noMoves;

    if (!moves.length) {
      moveListEl.replaceChildren();
      const empty = document.createElement('div');
      empty.className = 'ch-empty';
      empty.textContent = ui.movesEmpty;
      moveListEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (let i = 0; i < moves.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'ch-move-row';

      const no = document.createElement('span');
      no.className = 'n';
      no.textContent = `${Math.floor(i / 2) + 1}.`;
      row.appendChild(no);

      const first = document.createElement('span');
      const firstMove = moves[i];
      first.className = `mv${i === moves.length - 1 ? ' is-last' : ''}`;
      first.textContent = firstMove.san;
      row.appendChild(first);

      const second = document.createElement('span');
      const secondMove = moves[i + 1];
      second.className = `mv${i + 1 === moves.length - 1 ? ' is-last' : ''}`;
      second.textContent = secondMove ? secondMove.san : '';
      row.appendChild(second);

      frag.appendChild(row);
    }
    moveListEl.replaceChildren(frag);
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  /* ---------------- 汇总 ---------------- */

  function updateControls() {
    const g = state.game;
    undoBtn.disabled = g.history.length === 0;
    resignBtn.disabled = Boolean(g.result);
    flipBtn.setAttribute('aria-pressed', settings.flip ? 'true' : 'false');
    promoEl.hidden = !state.pending;
    promoEl.classList.toggle('is-white', state.pending ? g.turn === WHITE : false);
  }

  function render() {
    if (state.renderedFlip !== settings.flip) drawSquares();
    renderPieces();
    renderMarks();
    renderHints();
    renderStatus();
    renderPlayers();
    renderMoves();
    updateControls();
  }

  /* ---------------- 音效 ---------------- */

  const sound = createSoundKit({ storageKey: STORE_SOUND });

  function syncSoundButton() {
    const on = sound.enabled;
    const label = on ? ui.soundOn : ui.soundOff;
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', label);
    soundBtn.title = label;
    soundBtn.classList.toggle('is-muted', !on);
    soundText.textContent = label;
    setHidden(soundOnIcon, !on);
    setHidden(soundOffIcon, on);
  }

  /**
   * 一手棋可能同时是吃子 + 将军 + 将死，全部叠着播会糊成一团。
   * 所以主线只出一个音，将军和终局各自延后让位。
   */
  function cueForMove(move, game) {
    if (move.castle) sound.play('castle');
    else if (move.promotion) sound.play('promote');
    else if (move.captured) sound.play('capture');
    else sound.play('place');

    if (game.result) {
      sound.play(game.result.reason === 'checkmate' ? 'win' : 'draw', { delay: 0.3 });
    } else if (inCheck(game, game.turn)) {
      sound.play('check', { delay: 0.16 });
    }
  }

  /* ---------------- 提示 ---------------- */

  function toast(message) {
    if (!message) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function announce(message) {
    if (message) liveEl.textContent = message;
  }

  /* ---------------- 走子 ---------------- */

  function selectSquare(index) {
    state.selected = index;
    renderMarks();
    renderHints();
    renderStatus();
  }

  function clearSelection() {
    if (state.selected === null) return;
    state.selected = null;
    renderMarks();
    renderHints();
    renderStatus();
  }

  function commit(res, color) {
    const move = res.move;
    state.game = res.game;
    state.selected = null;
    state.pending = null;
    render();
    cueForMove(move, state.game);
    const suffix = state.game.result
      ? ` · ${resultText(state.game.result)}`
      : (inCheck(state.game, state.game.turn) ? ` · ${ui.checkNote}` : '');
    const line = `${colorName(color)} ${move.san}${suffix}`;
    announce(line);
    if (state.game.result) toast(resultText(state.game.result));
  }

  function tryMove(from, to) {
    const color = state.game.turn;
    const res = playMove(state.game, from, to);
    if (res.ok) {
      commit(res, color);
      return;
    }
    if (res.reason === 'promotion') {
      state.pending = { from, to, color };
      render();
      const first = promoEl.querySelector('[data-promo]');
      if (first) first.focus();
      return;
    }
    if (res.reason === 'finished') {
      toast(ui.gameOver);
      return;
    }
    toast(ui.illegal);
  }

  function handleSquare(index) {
    const g = state.game;
    if (g.result || state.pending) return;

    if (state.selected !== null) {
      if (index === state.selected) { clearSelection(); return; }
      const moves = movesFromSquare(g, state.selected);
      if (moves.some((move) => move.to === index)) {
        tryMove(state.selected, index);
        return;
      }
      const piece = g.board[index];
      if (piece && colorOf(piece) === g.turn) {
        selectSquare(index);
        return;
      }
      clearSelection();
      return;
    }

    const piece = g.board[index];
    if (!piece || colorOf(piece) !== g.turn) {
      if (piece) toast(ui.notYourPiece);
      return;
    }
    if (movesFromSquare(g, index).length === 0) {
      toast(ui.noLegalMoves);
      return;
    }
    selectSquare(index);
  }

  /* ---------------- 指针 ---------------- */

  function squareAt(clientX, clientY) {
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((clientX - rect.left) / rect.width) * VIEW - MARGIN;
    const y = ((clientY - rect.top) / rect.height) * VIEW - MARGIN;
    if (x < 0 || y < 0 || x >= BOARD || y >= BOARD) return null;
    const col = Math.floor(x / SQ);
    const row = Math.floor(y / SQ);
    return indexOfDisplay(row, col);
  }

  boardEl.addEventListener('click', (event) => {
    const index = squareAt(event.clientX, event.clientY);
    if (index === null) return;
    handleSquare(index);
  });

  boardEl.addEventListener('dblclick', (event) => event.preventDefault());

  /* ---------------- 操作 ---------------- */

  function handleUndo() {
    const prev = undo(state.game);
    if (!prev) { toast(ui.undoEmpty); return; }
    state.game = prev;
    state.selected = null;
    state.pending = null;
    render();
    sound.play('undo');
    toast(ui.undoDone);
    announce(ui.undoDone);
  }

  function handleResign() {
    const g = state.game;
    if (g.result) return;
    const now = Date.now();
    if (now > resignArmedAt) {
      resignArmedAt = now + 3500;
      toast(ui.resignConfirm);
      return;
    }
    resignArmedAt = 0;
    const next = resign(g, g.turn);
    if (!next) return;
    state.game = next;
    render();
    sound.play('win', { delay: 0.1 });
    toast(resultText(next.result));
    announce(resultText(next.result));
  }

  function handleRestart() {
    if (state.game.moves.length && Date.now() > restartArmedAt) {
      restartArmedAt = Date.now() + 3500;
      toast(ui.restartConfirm);
      return;
    }
    restartArmedAt = 0;
    state.game = createGame();
    state.selected = null;
    state.pending = null;
    render();
    toast(ui.newGameToast);
    announce(ui.newGameToast);
  }

  function handleFlip() {
    settings.flip = !settings.flip;
    saveSettings();
    state.selected = null;
    render();
  }

  /* ---------------- 升变 ---------------- */

  promoBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pending = state.pending;
      if (!pending) return;
      const type = btn.dataset.promo;
      if (!PROMOTION_TYPES.includes(type)) return;
      const color = pending.color;
      const res = playMove(state.game, pending.from, pending.to, type);
      if (!res.ok) {
        state.pending = null;
        render();
        toast(ui.illegal);
        return;
      }
      commit(res, color);
    });
  });

  root.querySelector('[data-action="promo-cancel"]').addEventListener('click', () => {
    state.pending = null;
    state.selected = null;
    render();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (state.pending) {
      state.pending = null;
      state.selected = null;
      render();
    } else if (state.selected !== null) {
      clearSelection();
    }
  });

  /* ---------------- 棋谱导出 ---------------- */

  function pgnText() {
    const d = new Date();
    const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    return gamePGN(state.game, {
      event: ui.pgnEvent,
      date,
      white: ui.white,
      black: ui.black,
    });
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* 继续降级 */ }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }

  root.querySelector('[data-action="copy-pgn"]').addEventListener('click', async () => {
    if (!state.game.moves.length) { toast(ui.nothingToCopy); return; }
    const ok = await copyText(pgnText());
    toast(ok ? ui.copied : ui.copyFailed);
  });

  root.querySelector('[data-action="download-pgn"]').addEventListener('click', () => {
    if (!state.game.moves.length) { toast(ui.nothingToCopy); return; }
    try {
      const blob = new Blob([pgnText()], { type: 'application/x-chess-pgn;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `toolwild-chess-${stamp}.pgn`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(ui.downloaded);
    } catch {
      toast(ui.copyFailed);
    }
  });

  /* ---------------- 全屏 / 沉浸 ---------------- */

  function setFsLabel(active) {
    const label = active ? ui.exitFullscreen : ui.fullscreen;
    fsText.textContent = label;
    fsBtn.setAttribute('aria-label', label);
    fsBtn.title = label;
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
      } catch { /* 走沉浸层 */ }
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

  /* ---------------- 按钮 ---------------- */

  soundBtn.addEventListener('click', () => {
    const on = sound.toggle();
    syncSoundButton();
    if (on) sound.play('place');
  });

  undoBtn.addEventListener('click', handleUndo);
  resignBtn.addEventListener('click', handleResign);
  flipBtn.addEventListener('click', handleFlip);
  root.querySelectorAll('[data-action="restart"]').forEach((btn) => {
    btn.addEventListener('click', handleRestart);
  });

  /* ---------------- 启动 ---------------- */

  syncSoundButton();
  render();
}

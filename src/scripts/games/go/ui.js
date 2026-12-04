/**
 * 围棋 UI 控制器
 *
 * 只做三件事：把状态机画成 SVG、把点击/触控换算成交叉点、把规则错误翻成提示。
 * 规则判定在 rules.js，对局流程在 game.js，数目在 score.js。
 */

import {
  BLACK, WHITE, EMPTY, idx, pointName, starPoints, columnLetter,
  normalizeSize, normalizeRuleset,
} from './rules.js';
import {
  createGame, playMove, passTurn, undo, resign, toggleDead, confirmScore,
  resumePlay, previewScore, toSGF,
} from './game.js';

const NS = 'http://www.w3.org/2000/svg';
const STORE = 'toolwild:go:settings';
const VIEW = 1000;
const MARGIN = 54;

const svgEl = (name, attrs = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function initGoUI(root, ui) {
  const boardEl = root.querySelector('[data-role="board"]');
  const gridLayer = root.querySelector('[data-role="grid-layer"]');
  const territoryLayer = root.querySelector('[data-role="territory-layer"]');
  const stoneLayer = root.querySelector('[data-role="stone-layer"]');
  const markLayer = root.querySelector('[data-role="mark-layer"]');
  const ghostLayer = root.querySelector('[data-role="ghost-layer"]');

  const turnDot = root.querySelector('[data-role="turn-dot"]');
  const turnText = root.querySelector('[data-role="turn-text"]');
  const hintEl = root.querySelector('[data-role="hint"]');
  const rulesHint = root.querySelector('[data-role="rules-hint"]');
  const komiEl = root.querySelector('[data-role="komi"]');

  const scoreCard = root.querySelector('[data-role="score-card"]');
  const scoreRules = root.querySelector('[data-role="score-rules"]');
  const scoreBody = root.querySelector('[data-role="score-body"]');
  const scoreResult = root.querySelector('[data-role="score-result"]');
  const confirmRow = root.querySelector('[data-role="confirm-row"]');
  const scoreNote = root.querySelector('[data-role="score-note"]');
  const confirmBtns = [...root.querySelectorAll('[data-confirm]')];
  const resumeBtn = root.querySelector('[data-action="resume"]');

  const moveListEl = root.querySelector('[data-role="move-list"]');
  const moveCountEl = root.querySelector('[data-role="move-count"]');
  const numbersToggle = root.querySelector('[data-role="numbers"]');
  const passBtn = root.querySelector('[data-action="pass"]');
  const undoBtn = root.querySelector('[data-action="undo"]');
  const resignBtn = root.querySelector('[data-action="resign"]');
  const toastEl = root.querySelector('[data-role="toast"]');
  const liveEl = root.querySelector('[data-role="live"]');
  const fsBtn = root.querySelector('[data-role="fs-btn"]');
  const fsText = root.querySelector('[data-role="fs-text"]');

  const sizeBtns = [...root.querySelectorAll('[data-size]')];
  const rulesBtns = [...root.querySelectorAll('[data-ruleset]')];

  const capBlack = root.querySelector('[data-role="cap-black"]');
  const capWhite = root.querySelector('[data-role="cap-white"]');
  const playerBlack = root.querySelector('[data-role="player-black"]');
  const playerWhite = root.querySelector('[data-role="player-white"]');

  /* ---------------- 设置（只存偏好，不存棋局） ---------------- */

  const settings = { size: 19, ruleset: 'chinese', numbers: false };
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE) || '{}');
    settings.size = normalizeSize(saved.size);
    settings.ruleset = normalizeRuleset(saved.ruleset);
    settings.numbers = Boolean(saved.numbers);
  } catch { /* 隐私模式：用默认值 */ }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORE, JSON.stringify(settings));
    } catch { /* 忽略 */ }
  }

  /* ---------------- 几何 ---------------- */

  let geo = null;

  function buildGeometry(size) {
    const span = VIEW - MARGIN * 2;
    const gap = span / (size - 1);
    return {
      size,
      gap,
      r: gap * 0.47,
      lineWidth: Math.max(1.4, 30 / size),
      coordFont: Math.min(26, Math.max(17, gap * 0.4)),
      coordOffset: Math.min(gap * 0.46, MARGIN - 20),
      span,
    };
  }

  const pos = (i) => MARGIN + i * geo.gap;

  /* ---------------- 状态 ---------------- */

  const state = {
    game: createGame({ size: settings.size, ruleset: settings.ruleset }),
    renderedMoves: -1,
    resignArmedAt: 0,
  };

  let ghost = null;

  let toastTimer = 0;
  /* 对局进行中改棋盘/规则 = 开新局，需要再点一次确认，避免误触丢棋 */
  let pendingChange = null;

  /* ---------------- 网格 ---------------- */

  function drawGrid(size) {
    geo = buildGeometry(size);
    gridLayer.replaceChildren();
    territoryLayer.replaceChildren();
    stoneLayer.replaceChildren();
    markLayer.replaceChildren();
    ghostLayer.replaceChildren();
    ghost = svgEl('circle', { class: 'go-ghost-stone', r: 10, cx: -99, cy: -99 });
    ghost.style.opacity = '0';
    ghostLayer.appendChild(ghost);

    boardEl.setAttribute('aria-label', ui.boardLabel.replace(/\{n\}/g, String(size)));

    const n = size;
    for (let i = 0; i < n; i += 1) {
      gridLayer.appendChild(svgEl('line', {
        class: 'go-line', x1: pos(0), y1: pos(i), x2: pos(n - 1), y2: pos(i),
      }));
      gridLayer.appendChild(svgEl('line', {
        class: 'go-line', x1: pos(i), y1: pos(0), x2: pos(i), y2: pos(n - 1),
      }));
    }
    gridLayer.appendChild(svgEl('rect', {
      class: 'go-frame',
      x: pos(0), y: pos(0), width: geo.span, height: geo.span,
    }));

    for (const [x, y] of starPoints(n)) {
      gridLayer.appendChild(svgEl('circle', {
        class: 'go-star', cx: pos(x), cy: pos(y), r: Math.max(2.4, geo.gap * 0.075),
      }));
    }

    const font = geo.coordFont;
    const off = geo.coordOffset;
    for (let i = 0; i < n; i += 1) {
      const letter = columnLetter(i);
      const rowLabel = String(n - i);
      for (const [cx, cy] of [[pos(i), pos(0) - off], [pos(i), pos(n - 1) + off]]) {
        const t = svgEl('text', {
          class: 'go-coord', x: cx, y: cy, 'font-size': font,
          'text-anchor': 'middle', 'dominant-baseline': 'middle',
        });
        t.textContent = letter;
        gridLayer.appendChild(t);
      }
      for (const [cx, cy] of [[pos(0) - off, pos(i)], [pos(n - 1) + off, pos(i)]]) {
        const t = svgEl('text', {
          class: 'go-coord', x: cx, y: cy, 'font-size': font,
          'text-anchor': 'middle', 'dominant-baseline': 'middle',
        });
        t.textContent = rowLabel;
        gridLayer.appendChild(t);
      }
    }
  }

  /* ---------------- 渲染：棋子 ---------------- */

  function renderStones(g) {
    const lastMove = g.moves[g.moves.length - 1];
    const animate = Boolean(lastMove && !lastMove.pass && g.moves.length === state.renderedMoves + 1);
    const numbers = new Map();
    if (settings.numbers) {
      g.moves.forEach((m, i) => {
        if (!m.pass) numbers.set(idx(g.size, m.x, m.y), i + 1);
      });
    }

    const frag = document.createDocumentFragment();
    for (let i = 0; i < g.board.length; i += 1) {
      const color = g.board[i];
      if (color === EMPTY) continue;
      const x = i % g.size;
      const y = (i - x) / g.size;
      const cx = pos(x);
      const cy = pos(y);
      const dead = g.dead.has(i);

      let cls = `go-stone is-${color === BLACK ? 'black' : 'white'}`;
      if (dead) cls += ' is-dead';
      if (animate && lastMove.x === x && lastMove.y === y) {
        cls += ' is-new';
      }

      const group = svgEl('g', { class: cls });
      group.appendChild(svgEl('circle', {
        class: 'go-stone-shadow', cx, cy: cy + geo.r * 0.09, r: geo.r,
      }));
      group.appendChild(svgEl('circle', { class: 'go-stone-face', cx, cy, r: geo.r }));

      const num = numbers.get(i);
      if (num) {
        const text = svgEl('text', {
          class: `go-stone-num is-${color === BLACK ? 'black' : 'white'}`,
          x: cx, y: cy, 'font-size': geo.r * 0.92,
          'text-anchor': 'middle', 'dominant-baseline': 'central',
        });
        text.textContent = String(num);
        group.appendChild(text);
      }
      frag.appendChild(group);
    }

    stoneLayer.replaceChildren(frag);
    state.renderedMoves = g.moves.length;
  }

  /* ---------------- 渲染：标记与地盘 ---------------- */

  function renderMarks(g) {
    const frag = document.createDocumentFragment();
    const tFrag = document.createDocumentFragment();

    if (g.phase === 'scoring' || (g.phase === 'finished' && g.result && g.result.reason === 'score')) {
      const score = previewScore(g);
      for (let i = 0; i < score.owner.length; i += 1) {
        const own = score.owner[i];
        if (own !== BLACK && own !== WHITE) continue;
        if (g.board[i] !== EMPTY) continue;
        const x = i % g.size;
        const y = (i - x) / g.size;
        const size = geo.gap * 0.26;
        tFrag.appendChild(svgEl('rect', {
          class: `go-territory-dot is-${own === BLACK ? 'black' : 'white'}`,
          x: pos(x) - size / 2,
          y: pos(y) - size / 2,
          width: size,
          height: size,
          rx: size * 0.24,
        }));
      }
    }

    /* 最后一手：小红圈，落在棋子上 */
    if (g.lastMove && !g.lastMove.pass && g.board[idx(g.size, g.lastMove.x, g.lastMove.y)] !== EMPTY) {
      frag.appendChild(svgEl('circle', {
        class: 'go-last',
        cx: pos(g.lastMove.x),
        cy: pos(g.lastMove.y),
        r: geo.r * 0.34,
      }));
    }

    /* 劫：禁着点画方框 */
    if (g.phase === 'playing' && g.koPoint >= 0) {
      const x = g.koPoint % g.size;
      const y = (g.koPoint - x) / g.size;
      const s = geo.gap * 0.5;
      frag.appendChild(svgEl('rect', {
        class: 'go-ko',
        x: pos(x) - s / 2,
        y: pos(y) - s / 2,
        width: s,
        height: s,
        rx: 2,
      }));
    }

    /* 死子：半透明 + 叉 */
    if (g.dead.size) {
      for (const i of g.dead) {
        if (g.board[i] === EMPTY) continue;
        const x = i % g.size;
        const y = (i - x) / g.size;
        const d = geo.r * 0.5;
        frag.appendChild(svgEl('path', {
          class: 'go-dead-x',
          d: `M${pos(x) - d} ${pos(y) - d}L${pos(x) + d} ${pos(y) + d}M${pos(x) + d} ${pos(y) - d}L${pos(x) - d} ${pos(y) + d}`,
        }));
      }
    }

    territoryLayer.replaceChildren(tFrag);
    markLayer.replaceChildren(frag);
  }

  /* ---------------- 渲染：状态与侧栏 ---------------- */

  const colorName = (color) => (color === WHITE ? ui.white : ui.black);

  function resultHeadline(result) {
    if (!result) return '';
    if (result.reason === 'resign') {
      return `${colorName(result.winner)} ${ui.byResign}`;
    }
    if (result.winner === 0) return ui.draw;
    const who = result.winner === BLACK ? ui.resultBlack : ui.resultWhite;
    return `${who} ${ui.margin.replace('{n}', fmt(result.detail ? result.detail.diff : 0))}`;
  }

  function renderStatus(g) {
    let text;
    let hint;
    if (g.result) {
      text = resultHeadline(g.result);
      hint = g.result.reason === 'resign' ? ui.hintResigned : ui.hintFinished;
    } else if (g.phase === 'scoring') {
      text = ui.scoringTitle;
      hint = ui.hintScoring;
    } else {
      text = g.turn === BLACK ? ui.blackToMove : ui.whiteToMove;
      hint = g.moves.length ? ui.hintPlay : ui.hintStart;
    }

    turnText.textContent = text;
    hintEl.textContent = hint;
    turnDot.classList.toggle('is-black', !g.result && g.turn === BLACK || Boolean(g.result && g.result.winner === BLACK));
    turnDot.classList.toggle('is-white', !g.result && g.turn === WHITE || Boolean(g.result && g.result.winner === WHITE));
    turnDot.classList.toggle('is-none', Boolean(g.result && g.result.winner === 0));

    rulesHint.textContent = g.ruleset === 'chinese' ? ui.rulesHintChinese : ui.rulesHintJapanese;
    komiEl.textContent = ui.komiInfo.replace('{n}', fmt(g.komi));

    playerBlack.classList.toggle('is-turn', !g.result && g.phase === 'playing' && g.turn === BLACK);
    playerWhite.classList.toggle('is-turn', !g.result && g.phase === 'playing' && g.turn === WHITE);
    boardEl.classList.toggle('is-scoring', g.phase === 'scoring');
    capBlack.textContent = String(g.captures[BLACK]);
    capWhite.textContent = String(g.captures[WHITE]);
  }

  function scoreRows(g, score) {
    const chinese = g.ruleset === 'chinese';
    const rows = [];
    if (chinese) rows.push([ui.rowStones, score.black.stones, score.white.stones]);
    rows.push([ui.rowTerritory, score.black.territory, score.white.territory]);
    if (!chinese) rows.push([ui.rowPrisoners, score.black.prisoners, score.white.prisoners]);
    rows.push([ui.rowKomi, '—', fmt(score.komi)]);
    rows.push(['__total__', fmt(score.black.total), fmt(score.white.total)]);
    return rows;
  }

  function renderScore(g) {
    const show = g.phase === 'scoring' || Boolean(g.result && g.result.reason === 'score');
    scoreCard.hidden = !show;
    if (!show) return;

    const score = previewScore(g);
    scoreRules.textContent = g.ruleset === 'chinese' ? ui.chineseScore : ui.japaneseScore;

    const head = `<div class="go-score-row is-head"><span></span><b>${ui.black}</b><b>${ui.white}</b></div>`;
    const body = scoreRows(g, score).map(([label, b, w]) => {
      if (label === '__total__') {
        return `<div class="go-score-row is-total"><span>${ui.rowTotal}</span><b>${b}</b><b>${w}</b></div>`;
      }
      return `<div class="go-score-row"><span>${label}</span><b>${b}</b><b>${w}</b></div>`;
    }).join('');
    scoreBody.innerHTML = head + body;

    const notes = [];
    notes.push(ui.neutralInfo.replace('{n}', String(score.neutral)));
    if (g.ruleset === 'japanese') {
      notes.push(ui.deadInfo.replace('{b}', String(score.deadBlack)).replace('{w}', String(score.deadWhite)));
    }
    const noteEl = `<p class="go-score-meta">${notes.join(' · ')}</p>`;
    scoreBody.insertAdjacentHTML('beforeend', noteEl);

    scoreResult.textContent = g.result ? resultHeadline(g.result) : '';
    scoreResult.hidden = !g.result;

    const scoring = g.phase === 'scoring';
    confirmRow.hidden = !scoring;
    scoreNote.hidden = !scoring;
    resumeBtn.hidden = !scoring;

    confirmBtns.forEach((btn) => {
      const color = Number(btn.dataset.confirm);
      const done = Boolean(g.confirm[color]);
      btn.disabled = done;
      btn.classList.toggle('is-done', done);
      btn.setAttribute('aria-pressed', done ? 'true' : 'false');
      btn.textContent = done
        ? `${color === BLACK ? ui.confirmBlack : ui.confirmWhite} · ${ui.confirmed}`
        : (color === BLACK ? ui.confirmBlack : ui.confirmWhite);
    });
  }

  function renderMoves(g) {
    moveCountEl.textContent = g.moves.length
      ? ui.movesCount.replace('{n}', String(g.moves.length))
      : ui.noMoves;

    if (!g.moves.length) {
      moveListEl.innerHTML = `<div class="go-empty">${ui.movesEmpty}</div>`;
      return;
    }

    const rows = [];
    for (let i = 0; i < g.moves.length; i += 2) {
      const b = g.moves[i];
      const w = g.moves[i + 1];
      const lastB = i === g.moves.length - 1 ? ' is-last' : '';
      const lastW = i + 1 === g.moves.length - 1 ? ' is-last' : '';
      const cell = (m) => (m ? (m.pass ? ui.passMove : pointName(g.size, m.x, m.y)) : '');
      rows.push(
        `<div class="go-move-row"><span class="n">${i / 2 + 1}.</span>`
        + `<span class="b${lastB}">${cell(b)}</span>`
        + `<span class="w${lastW}">${cell(w)}</span></div>`,
      );
    }
    moveListEl.innerHTML = rows.join('');
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  function render() {
    const g = state.game;
    if (!geo || geo.size !== g.size) drawGrid(g.size);
    renderStones(g);
    renderMarks(g);
    renderStatus(g);
    renderScore(g);
    renderMoves(g);
    updateControls(g);
  }

  function updateControls(g) {
    passBtn.disabled = g.phase !== 'playing';
    undoBtn.disabled = g.history.length === 0;
    resignBtn.disabled = g.phase === 'finished';
    sizeBtns.forEach((b) => {
      const active = Number(b.dataset.size) === g.size;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    rulesBtns.forEach((b) => {
      const active = b.dataset.ruleset === g.ruleset;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    numbersToggle.checked = settings.numbers;
  }

  /* ---------------- 提示 ---------------- */

  function toast(message) {
    if (!message) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 2000);
  }

  function announce(message) {
    if (message) liveEl.textContent = message;
  }

  function reasonText(reason) {
    if (reason === 'ko') return ui.koIllegal;
    if (reason === 'superko') return ui.superkoIllegal;
    if (reason === 'suicide') return ui.suicideIllegal;
    if (reason === 'occupied') return ui.occupied;
    if (reason === 'phase') return ui.notPlaying;
    return ui.illegal;
  }

  /* ---------------- 操作 ---------------- */

  function applySetting(kind, value) {
    if (kind === 'size') settings.size = value;
    else settings.ruleset = value;
    saveSettings();
    newGame({ notify: true });
  }

  function requestSetting(kind, value) {
    if (state.game.moves.length === 0) {
      applySetting(kind, value);
      return;
    }
    const key = `${kind}:${value}`;
    const now = Date.now();
    if (pendingChange && pendingChange.key === key && now < pendingChange.at) {
      pendingChange = null;
      applySetting(kind, value);
      return;
    }
    pendingChange = { key, at: now + 4000 };
    toast(ui.changeConfirm);
  }

  function newGame(options = {}) {
    const hadMoves = state.game.moves.length > 0;
    state.game = createGame({
      size: settings.size,
      ruleset: settings.ruleset,
    });
    state.renderedMoves = -1;
    render();
    if (hadMoves && options.notify) toast(ui.newGameToast);
    if (options.notify) announce(ui.newGameToast);
  }

  function handlePlace(x, y) {
    const g = state.game;
    if (g.phase === 'scoring') {
      if (g.board[idx(g.size, x, y)] === EMPTY) return;
      const next = toggleDead(g, x, y);
      if (next) {
        state.game = next;
        render();
      }
      return;
    }
    if (g.phase !== 'playing') return;

    const color = g.turn;
    const res = playMove(g, x, y);
    if (!res.ok) {
      toast(reasonText(res.reason));
      return;
    }
    state.game = res.game;
    render();
    const captured = res.captured.length ? ` · ${ui.captureCount.replace('{n}', String(res.captured.length))}` : '';
    announce(`${colorName(color)} ${pointName(g.size, x, y)}${captured}`);
  }

  function handlePass() {
    const g = state.game;
    if (g.phase !== 'playing') return;
    const color = g.turn;
    const res = passTurn(g);
    if (!res.ok) return;
    state.game = res.game;
    render();
    if (res.enteredScoring) {
      toast(ui.passSecond);
      announce(ui.passSecond);
    } else {
      toast(ui.passNote.replace('{name}', colorName(color)));
      announce(ui.passNote.replace('{name}', colorName(color)));
    }
  }

  function handleUndo() {
    const next = undo(state.game);
    if (!next) {
      toast(ui.undoEmpty);
      return;
    }
    state.game = next;
    render();
    announce(ui.undoDone);
  }

  function handleResign() {
    const g = state.game;
    if (g.phase === 'finished') return;
    const now = Date.now();
    if (now > state.resignArmedAt) {
      state.resignArmedAt = now + 3500;
      toast(ui.resignConfirm);
      return;
    }
    state.resignArmedAt = 0;
    const next = resign(g, g.turn);
    if (!next) return;
    state.game = next;
    render();
    toast(resultHeadline(next.result));
    announce(resultHeadline(next.result));
  }

  function handleConfirm(color) {
    const next = confirmScore(state.game, color);
    if (!next) return;
    state.game = next;
    render();
    if (next.phase === 'finished') {
      toast(resultHeadline(next.result));
      announce(resultHeadline(next.result));
    } else {
      toast(ui.confirmed);
    }
  }

  function handleResume() {
    const next = resumePlay(state.game);
    if (!next) return;
    state.game = next;
    render();
    toast(ui.resumeDone);
    announce(ui.resumeDone);
  }

  /* ---------------- 指针 ---------------- */

  function pointAt(clientX, clientY) {
    const rect = boardEl.getBoundingClientRect();
    if (!rect.width || !geo) return null;
    const vx = ((clientX - rect.left) / rect.width) * VIEW;
    const vy = ((clientY - rect.top) / rect.height) * VIEW;
    const gx = Math.round((vx - MARGIN) / geo.gap);
    const gy = Math.round((vy - MARGIN) / geo.gap);
    if (gx < 0 || gx >= geo.size || gy < 0 || gy >= geo.size) return null;
    const dx = vx - pos(gx);
    const dy = vy - pos(gy);
    if (Math.hypot(dx, dy) > geo.gap * 0.58) return null;
    return { x: gx, y: gy };
  }

  boardEl.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || !ghost) return;
    const g = state.game;
    if (g.phase !== 'playing') { ghost.style.opacity = '0'; return; }
    const p = pointAt(event.clientX, event.clientY);
    if (!p) { ghost.style.opacity = '0'; return; }
    const point = idx(g.size, p.x, p.y);
    if (g.board[point] !== EMPTY || point === g.koPoint) {
      ghost.style.opacity = '0';
      return;
    }
    ghost.setAttribute('cx', pos(p.x));
    ghost.setAttribute('cy', pos(p.y));
    ghost.setAttribute('r', geo.r);
    ghost.setAttribute('class', `go-ghost-stone is-${g.turn === BLACK ? 'black' : 'white'}`);
    ghost.style.opacity = '0.34';
  });

  boardEl.addEventListener('pointerleave', () => { if (ghost) ghost.style.opacity = '0'; });

  boardEl.addEventListener('click', (event) => {
    if (ghost) ghost.style.opacity = '0';
    const p = pointAt(event.clientX, event.clientY);
    if (!p) return;
    handlePlace(p.x, p.y);
  });

  /* 防止移动端双击缩放打断连续落子 */
  boardEl.addEventListener('dblclick', (event) => event.preventDefault());

  /* ---------------- 按钮 ---------------- */

  passBtn.addEventListener('click', handlePass);
  undoBtn.addEventListener('click', handleUndo);
  resignBtn.addEventListener('click', handleResign);
  resumeBtn.addEventListener('click', handleResume);

  root.querySelectorAll('[data-action="restart"]').forEach((btn) => {
    btn.addEventListener('click', () => newGame({ notify: true }));
  });

  confirmBtns.forEach((btn) => {
    btn.addEventListener('click', () => handleConfirm(Number(btn.dataset.confirm)));
  });

  sizeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = Number(btn.dataset.size);
      if (size === settings.size) return;
      requestSetting('size', size);
    });
  });

  rulesBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const ruleset = normalizeRuleset(btn.dataset.ruleset);
      if (ruleset === settings.ruleset) return;
      requestSetting('ruleset', ruleset);
    });
  });

  numbersToggle.addEventListener('change', () => {
    settings.numbers = numbersToggle.checked;
    saveSettings();
    render();
  });

  root.querySelector('[data-action="copy-sgf"]').addEventListener('click', async () => {
    if (!state.game.moves.length) {
      toast(ui.nothingToCopy);
      return;
    }
    const ok = await copyText(toSGF(state.game));
    toast(ok ? ui.copied : ui.copyFailed);
  });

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

  /* ---------------- 启动 ---------------- */

  numbersToggle.checked = settings.numbers;
  render();
}

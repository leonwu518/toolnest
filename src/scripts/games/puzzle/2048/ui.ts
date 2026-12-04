/**
 * 2048 界面层：把引擎状态映射到 DOM、处理键盘/触摸/按钮、保存最高分。
 * 规则与计分全部在 engine.ts，这里不做任何棋盘计算。
 */
import { Game2048, type Direction, type MoveOutcome, type Tile } from './engine';

const BEST_KEY = 'toolwild:2048:best';
const MOVE_MS = 120;

const app = document.querySelector<HTMLElement>('[data-role="app"]');
if (app) init(app);

function init(root: HTMLElement): void {
  const board = root.querySelector<HTMLElement>('[data-role="board"]')!;
  const tilesLayer = root.querySelector<HTMLElement>('[data-role="tiles"]')!;
  const overlay = root.querySelector<HTMLElement>('[data-role="overlay"]')!;
  const overlayTitle = root.querySelector<HTMLElement>('[data-role="overlay-title"]')!;
  const overlayText = root.querySelector<HTMLElement>('[data-role="overlay-text"]')!;
  const keepBtn = root.querySelector<HTMLButtonElement>('[data-action="keep"]')!;
  const undoBtn = root.querySelector<HTMLButtonElement>('[data-action="undo"]')!;
  const scoreEl = root.querySelector<HTMLElement>('[data-role="score"]')!;
  const bestEl = root.querySelector<HTMLElement>('[data-role="best"]')!;
  const statusEl = root.querySelector<HTMLElement>('[data-role="status"]')!;
  const strings = root.querySelector<HTMLElement>('[data-role="strings"]')!;

  const msg = {
    winTitle: strings.dataset.winTitle || 'You win',
    winText: strings.dataset.winText || '',
    overTitle: strings.dataset.overTitle || 'Game over',
    overText: strings.dataset.overText || '',
    announceWin: strings.dataset.announceWin || 'You reached 2048',
    announceOver: strings.dataset.announceOver || 'No moves left',
    announceMerge: strings.dataset.announceMerge || 'Merged',
    announceNew: strings.dataset.announceNew || 'New tile',
    announceUndo: strings.dataset.announceUndo || 'Move undone',
    announceBlocked: strings.dataset.announceBlocked || '',
    announceBest: strings.dataset.announceBest || 'New best score',
  };

  const game = new Game2048({ size: 4 });
  const elements = new Map<number, HTMLElement>();
  let best = readBest();
  let locked = false;
  let winShown = false;
  let overlayOpen = false;

  bestEl.textContent = String(best);
  renderAll(game.getTiles());
  updateScore(game.getScore());

  /* ---------------- 渲染 ---------------- */

  function createTile(tile: Tile): HTMLElement {
    const el = document.createElement('div');
    el.className = 'pz-tile';
    el.dataset.id = String(tile.id);
    tilesLayer.append(el);
    return el;
  }

  function paintTile(el: HTMLElement, tile: Tile): void {
    el.style.setProperty('--row', String(tile.row));
    el.style.setProperty('--col', String(tile.col));
    el.dataset.value = String(tile.value);
    el.dataset.len = String(String(tile.value).length);
    el.textContent = String(tile.value);
  }

  /** 整盘重绘（开局、撤销），不做位移动画 */
  function renderAll(tiles: Tile[]): void {
    tilesLayer.textContent = '';
    elements.clear();
    for (const tile of tiles) {
      const el = createTile(tile);
      paintTile(el, tile);
      el.classList.add('is-in');
      elements.set(tile.id, el);
    }
  }

  function applyOutcome(outcome: MoveOutcome): void {
    const merged = new Set(outcome.merges.map((m) => m.keptId));

    /* 被合并掉的棋子先滑到目标格，再淡出 */
    for (const merge of outcome.merges) {
      const el = elements.get(merge.removedId);
      if (!el) continue;
      el.style.setProperty('--row', String(merge.row));
      el.style.setProperty('--col', String(merge.col));
      el.classList.add('is-consumed');
      elements.delete(merge.removedId);
      window.setTimeout(() => el.remove(), MOVE_MS);
    }

    for (const tile of outcome.tiles) {
      let el = elements.get(tile.id);
      if (!el) {
        el = createTile(tile);
        elements.set(tile.id, el);
        paintTile(el, tile);
        el.classList.add('is-in');
        if (outcome.spawned && outcome.spawned.id === tile.id) el.classList.add('is-new');
        continue;
      }
      paintTile(el, tile);
      if (merged.has(tile.id)) {
        el.classList.remove('is-merged');
        void el.offsetWidth;
        el.classList.add('is-merged');
      }
    }

    updateScore(outcome.gained);
  }

  function updateScore(gained: number): void {
    const score = game.getScore();
    scoreEl.textContent = String(score);

    if (gained > 0) announce(`${msg.announceMerge} +${gained}`);

    if (score > best) {
      const first = best === 0;
      best = score;
      bestEl.textContent = String(best);
      writeBest(best);
      if (!first) announce(msg.announceBest);
    }
    undoBtn.disabled = !game.canUndo();
  }

  function announce(text: string): void {
    if (!text) return;
    statusEl.textContent = '';
    window.setTimeout(() => { statusEl.textContent = text; }, 30);
  }

  /* ---------------- 覆盖层 ---------------- */

  function showOverlay(kind: 'win' | 'over'): void {
    overlayOpen = true;
    overlayTitle.textContent = kind === 'win' ? msg.winTitle : msg.overTitle;
    overlayText.textContent = kind === 'win' ? msg.winText : msg.overText;
    keepBtn.hidden = kind !== 'win';
    overlay.hidden = false;
    (keepBtn.hidden ? overlay.querySelector<HTMLElement>('[data-action="new"]') : keepBtn)?.focus();
  }

  function hideOverlay(): void {
    overlayOpen = false;
    overlay.hidden = true;
    board.focus({ preventScroll: true });
  }

  /* ---------------- 操作 ---------------- */

  function move(dir: Direction): void {
    if (locked || overlayOpen) return;
    const outcome = game.move(dir);
    if (!outcome.moved) {
      if (msg.announceBlocked) announce(msg.announceBlocked);
      return;
    }

    locked = true;
    window.setTimeout(() => { locked = false; }, MOVE_MS);
    applyOutcome(outcome);

    if (outcome.won && !winShown) {
      winShown = true;
      announce(msg.announceWin);
      showOverlay('win');
      return;
    }
    if (outcome.over) {
      announce(msg.announceOver);
      showOverlay('over');
    }
  }

  function newGame(): void {
    game.reset();
    winShown = false;
    locked = false;
    hideOverlay();
    renderAll(game.getTiles());
    scoreEl.textContent = '0';
    undoBtn.disabled = true;
    announce(msg.announceNew);
  }

  function undo(): void {
    const restored = game.undo();
    if (!restored) return;
    locked = false;
    hideOverlay();
    /* 撤销后若棋盘上仍有 2048，不应再次弹胜利提示 */
    winShown = game.hasWon();
    renderAll(restored.tiles);
    scoreEl.textContent = String(restored.score);
    undoBtn.disabled = !game.canUndo();
    announce(msg.announceUndo);
  }

  /* ---------------- 事件 ---------------- */

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const moveBtn = target.closest<HTMLElement>('[data-move]');
    if (moveBtn?.dataset.move) {
      move(moveBtn.dataset.move as Direction);
      return;
    }
    const action = target.closest<HTMLElement>('[data-action]')?.dataset.action;
    if (action === 'new') newGame();
    else if (action === 'undo') undo();
    else if (action === 'keep') {
      hideOverlay();
      continueAfterWin();
    }
  });

  function continueAfterWin(): void {
    if (game.isOver()) showOverlay('over');
  }

  const KEY_MAP: Record<string, Direction> = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
    W: 'up', S: 'down', A: 'left', D: 'right',
  };

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;
    const el = event.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;

    if (event.key === 'z' || event.key === 'Z') {
      if (overlayOpen) return;
      event.preventDefault();
      undo();
      return;
    }

    const dir = KEY_MAP[event.key];
    if (!dir) return;
    if (event.repeat) {
      /* 长按不重复触发，避免一格一格的误操作 */
      event.preventDefault();
      return;
    }
    event.preventDefault();
    move(dir);
  });

  /* 失焦时解锁，避免动画计时器被打断后输入永久失效 */
  window.addEventListener('blur', () => { locked = false; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) locked = false;
  });

  /* 触摸滑动：只有明确判定为滑动（>28px）才阻止页面滚动 */
  const THRESHOLD = 28;
  let touchStart: { x: number; y: number } | null = null;
  let touchHandled = false;

  board.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) { touchStart = null; return; }
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    touchHandled = false;
  }, { passive: true });

  board.addEventListener('touchmove', (event) => {
    if (!touchStart || touchHandled || event.touches.length !== 1) return;
    const dx = event.touches[0].clientX - touchStart.x;
    const dy = event.touches[0].clientY - touchStart.y;
    if (Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;

    const dir: Direction = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');

    event.preventDefault();
    touchHandled = true;
    move(dir);
  }, { passive: false });

  board.addEventListener('touchend', () => {
    touchStart = null;
    touchHandled = false;
  }, { passive: true });

  board.addEventListener('touchcancel', () => {
    touchStart = null;
    touchHandled = false;
  }, { passive: true });
}

/* ---------------- 存储 ---------------- */

function readBest(): number {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeBest(value: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* 隐私模式下写入失败，最高分仅留存在本次会话 */
  }
}

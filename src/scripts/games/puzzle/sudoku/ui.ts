/**
 * 数独界面层：9×9 网格、数字键盘、笔记模式、计时器与本地存档。
 * 题目生成（generator.ts）与对局状态（engine.ts）都在别处，这里只做渲染与输入。
 */
import { generatePuzzle, type Difficulty, type Puzzle } from './generator';
import { SudokuGame, type SerializedSudoku } from './engine';

const SAVE_KEY = 'toolwild:sudoku:save';
const BEST_KEY = 'toolwild:sudoku:best';
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

const app = document.querySelector<HTMLElement>('[data-role="app"]');
if (app) init(app);

function init(root: HTMLElement): void {
  const board = root.querySelector<HTMLElement>('[data-role="board"]')!;
  const timerEl = root.querySelector<HTMLElement>('[data-role="timer"]')!;
  const bestEl = root.querySelector<HTMLElement>('[data-role="best"]')!;
  const progressEl = root.querySelector<HTMLElement>('[data-role="progress"]')!;
  const overlay = root.querySelector<HTMLElement>('[data-role="overlay"]')!;
  const overlayTitle = root.querySelector<HTMLElement>('[data-role="overlay-title"]')!;
  const overlayText = root.querySelector<HTMLElement>('[data-role="overlay-text"]')!;
  const pausedLayer = root.querySelector<HTMLElement>('[data-role="paused"]')!;
  const undoBtn = root.querySelector<HTMLButtonElement>('[data-action="undo"]')!;
  const noteBtn = root.querySelector<HTMLButtonElement>('[data-action="note"]')!;
  const strings = root.querySelector<HTMLElement>('[data-role="strings"]')!;

  const msg = {
    doneText: strings.dataset.doneText || '',
    doneRecord: strings.dataset.doneRecord || '',
    checkOk: strings.dataset.checkOk || 'No mistakes so far',
    checkFound: strings.dataset.checkFound || '{n} wrong',
    hintUsed: strings.dataset.hintUsed || 'Hint used',
    undoEmpty: strings.dataset.undoEmpty || 'Nothing to undo',
    noSpace: strings.dataset.noSpace || 'Board is full',
    solved: strings.dataset.solved || 'Puzzle solved',
    cleared: strings.dataset.cleared || 'Cell cleared',
  };

  let best = readBest();
  let game = boot();
  let notesMode = false;
  let paused = false;
  let running = !game.completed;
  let startedAt = Date.now();
  let baseElapsed = game.elapsedMs;
  let timerId = 0;
  let flashTimer = 0;
  let flashCells = new Set<number>();

  buildBoard();
  setDifficultyButtons(game.difficulty);
  render();
  updateTimerText();
  syncTimer();

  if (game.completed) {
    showComplete();
  } else {
    /* 首次载入即存档：刷新后能回到同一道题，而不是重新生成 */
    saveNow();
  }

  /* ---------------- 启动与存档 ---------------- */

  function boot(): SudokuGame {
    const saved = readSave();
    if (saved && !saved.completed) {
      return new SudokuGame(
        { puzzle: saved.puzzle, solution: saved.solution, difficulty: saved.difficulty, givens: saved.givens },
        saved,
      );
    }
    const difficulty = readSave()?.difficulty ?? 'medium';
    return new SudokuGame(generatePuzzle(difficulty));
  }

  function elapsedMs(): number {
    if (!running) return baseElapsed;
    return baseElapsed + (Date.now() - startedAt);
  }

  function setElapsed(ms: number): void {
    baseElapsed = ms;
    startedAt = Date.now();
  }

  function syncTimer(): void {
    window.clearInterval(timerId);
    if (!running) return;
    timerId = window.setInterval(() => {
      updateTimerText();
    }, 500);
  }

  function saveNow(): void {
    const data = game.serialize(elapsedMs());
    writeJSON(SAVE_KEY, data);
    writeJSON(BEST_KEY, best);
  }

  /* ---------------- 棋盘 ---------------- */

  function buildBoard(): void {
    board.textContent = '';
    board.tabIndex = -1;
    for (let i = 0; i < 81; i += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'sd-cell';
      cell.dataset.index = String(i);
      cell.setAttribute('role', 'gridcell');
      cell.tabIndex = -1;
      const value = document.createElement('span');
      value.className = 'sd-value';
      const notes = document.createElement('span');
      notes.className = 'sd-notes';
      for (let n = 1; n <= 9; n += 1) {
        const dot = document.createElement('i');
        dot.dataset.note = String(n);
        notes.append(dot);
      }
      cell.append(value, notes);
      board.append(cell);
    }
  }

  function render(): void {
    const conflicts = game.conflicts();
    const selectedValue = game.selected >= 0 ? game.grid[game.selected] : 0;
    const row = game.selected >= 0 ? Math.floor(game.selected / 9) : -1;
    const col = game.selected >= 0 ? game.selected % 9 : -1;
    const box = game.selected >= 0 ? Math.floor(row / 3) * 3 + Math.floor(col / 3) : -1;

    for (let i = 0; i < 81; i += 1) {
      const cell = board.children[i] as HTMLElement;
      const value = game.grid[i];
      const fixed = game.isFixed(i);
      const isPeer = game.selected >= 0 && (
        Math.floor(i / 9) === row || i % 9 === col ||
        Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3) === box
      );

      cell.classList.toggle('is-fixed', fixed);
      cell.classList.toggle('is-selected', game.selected === i);
      cell.classList.toggle('is-peer', isPeer && game.selected !== i);
      cell.classList.toggle('is-same', Boolean(selectedValue) && value === selectedValue && game.selected !== i);
      cell.classList.toggle('is-conflict', conflicts.has(i));
      cell.classList.toggle('is-wrong', flashCells.has(i));
      cell.classList.toggle('is-hint', game.revealed[i]);
      cell.tabIndex = game.selected === i ? 0 : -1;

      const valueEl = cell.querySelector<HTMLElement>('.sd-value')!;
      valueEl.textContent = value ? String(value) : '';

      const noteBits = game.notes[i];
      const notesEl = cell.querySelector<HTMLElement>('.sd-notes')!;
      notesEl.hidden = Boolean(value) || noteBits === 0;
      for (let n = 1; n <= 9; n += 1) {
        const dot = notesEl.children[n - 1] as HTMLElement;
        dot.classList.toggle('on', Boolean(noteBits & (1 << n)));
      }

      const label = value
        ? `R${Math.floor(i / 9) + 1} C${i % 9 + 1}, ${value}${fixed ? ', fixed' : ''}`
        : `R${Math.floor(i / 9) + 1} C${i % 9 + 1}, empty`;
      cell.setAttribute('aria-label', label);
    }

    undoBtn.disabled = !game.canUndo();
    noteBtn.setAttribute('aria-pressed', notesMode ? 'true' : 'false');
    noteBtn.classList.toggle('is-active', notesMode);
    bestEl.textContent = best[game.difficulty] ? formatTime(best[game.difficulty]) : '—';
    progressEl.textContent = `${game.filledCount()} / 81`;
    markPad();
  }

  /** 数字键盘上把已用完的数字变淡 */
  function markPad(): void {
    const counts = new Array(10).fill(0);
    for (const v of game.grid) if (v) counts[v] += 1;
    for (const key of root.querySelectorAll<HTMLElement>('[data-digit]')) {
      const digit = Number(key.dataset.digit);
      key.classList.toggle('is-done', digit > 0 && counts[digit] >= 9);
    }
  }

  /* ---------------- 计时 ---------------- */

  function updateTimerText(): void {
    timerEl.textContent = formatTime(Math.floor(elapsedMs() / 1000));
  }

  function formatTime(totalSeconds: number): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  /* ---------------- 操作 ---------------- */

  function select(index: number): void {
    if (index < 0 || index > 80) return;
    game.selected = index;
    render();
  }

  function firstEmpty(): number {
    for (let i = 0; i < 81; i += 1) if (!game.isFixed(i) && game.grid[i] === 0) return i;
    return -1;
  }

  function inputDigit(digit: number): void {
    if (paused || game.completed) return;
    if (game.selected < 0) {
      const fallback = firstEmpty();
      if (fallback < 0) return;
      game.selected = fallback;
    }
    if (digit === 0) { erase(); return; }

    if (notesMode) {
      if (game.grid[game.selected] !== 0) return;
      if (game.toggleNote(game.selected, digit)) afterChange();
      return;
    }

    if (game.setValue(game.selected, digit)) {
      afterChange();
      if (game.completed) showComplete();
    }
  }

  function erase(): void {
    if (paused || game.completed || game.selected < 0) return;
    if (game.erase(game.selected)) {
      afterChange();
      announce(msg.cleared);
    }
  }

  function undo(): void {
    if (paused) return;
    if (!game.undo()) { announce(msg.undoEmpty); return; }
    flashCells.clear();
    game.completed = game.checkComplete();
    afterChange();
  }

  function hint(): void {
    if (paused || game.completed) return;
    const index = game.hint();
    if (index < 0) { announce(msg.noSpace); return; }
    game.selected = index;
    flashCells.clear();
    afterChange();
    announce(msg.hintUsed);
    if (game.completed) showComplete();
  }

  function check(): void {
    if (paused) return;
    const wrong = game.wrongCells();
    if (wrong.length === 0) {
      announce(game.checkComplete() ? msg.solved : msg.checkOk);
      return;
    }
    flashCells = new Set(wrong);
    render();
    announce(msg.checkFound.replace('{n}', String(wrong.length)));
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => {
      flashCells.clear();
      render();
    }, 2600);
  }

  function afterChange(): void {
    render();
    saveNow();
  }

  function toggleNotes(): void {
    notesMode = !notesMode;
    render();
  }

  function newPuzzle(difficulty: Difficulty): void {
    const puzzle: Puzzle = generatePuzzle(difficulty);
    game = new SudokuGame(puzzle);
    notesMode = false;
    paused = false;
    overlay.hidden = true;
    pausedLayer.hidden = true;
    flashCells.clear();
    setElapsed(0);
    running = true;
    syncTimer();
    setDifficultyButtons(difficulty);
    render();
    updateTimerText();
    saveNow();
    const first = firstEmpty();
    if (first >= 0) {
      game.selected = first;
      render();
      (board.children[first] as HTMLElement).focus({ preventScroll: true });
    }
  }

  function restart(): void {
    const difficulty = game.difficulty;
    game.restart();
    notesMode = false;
    paused = false;
    overlay.hidden = true;
    pausedLayer.hidden = true;
    flashCells.clear();
    setElapsed(0);
    running = true;
    syncTimer();
    setDifficultyButtons(difficulty);
    render();
    updateTimerText();
    saveNow();
  }

  function setPaused(next: boolean): void {
    paused = next;
    pausedLayer.hidden = !next;
    if (next) {
      if (running) {
        setElapsed(elapsedMs());
        running = false;
        window.clearInterval(timerId);
      }
      (pausedLayer.querySelector('button') as HTMLButtonElement)?.focus();
    } else {
      running = true;
      startedAt = Date.now();
      syncTimer();
      saveNow();
      board.focus({ preventScroll: true });
    }
  }

  function showComplete(): void {
    running = false;
    window.clearInterval(timerId);
    const seconds = Math.floor(elapsedMs() / 1000);
    overlayTitle.textContent = msg.solved;
    const record = !best[game.difficulty] || seconds < best[game.difficulty];
    if (record) {
      best[game.difficulty] = seconds;
      writeJSON(BEST_KEY, best);
    }
    const timeText = formatTime(seconds);
    overlayText.textContent = record
      ? `${msg.doneRecord.replace('{time}', timeText)}`
      : `${msg.doneText.replace('{time}', timeText)}`;
    bestEl.textContent = best[game.difficulty] ? formatTime(best[game.difficulty]) : '—';
    overlay.hidden = false;
    saveNow();
    (overlay.querySelector('button') as HTMLButtonElement)?.focus();
  }

  function setDifficultyButtons(difficulty: Difficulty): void {
    for (const btn of root.querySelectorAll<HTMLElement>('[data-diff]')) {
      btn.setAttribute('aria-pressed', btn.dataset.diff === difficulty ? 'true' : 'false');
      btn.classList.toggle('is-active', btn.dataset.diff === difficulty);
    }
  }

  function announce(text: string): void {
    progressEl.textContent = text;
    window.setTimeout(() => {
      if (progressEl.textContent === text) progressEl.textContent = `${game.filledCount()} / 81`;
    }, 2200);
  }

  /* ---------------- 事件 ---------------- */

  board.addEventListener('click', (event) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-index]');
    if (!cell) return;
    select(Number(cell.dataset.index));
    if (!paused && !game.completed) cell.focus({ preventScroll: true });
  });

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const digitBtn = target.closest<HTMLElement>('[data-digit]');
    if (digitBtn) { inputDigit(Number(digitBtn.dataset.digit)); return; }

    const diffBtn = target.closest<HTMLElement>('[data-diff]');
    if (diffBtn?.dataset.diff) { newPuzzle(diffBtn.dataset.diff as Difficulty); return; }

    const action = target.closest<HTMLElement>('[data-action]')?.dataset.action;
    if (!action) return;
    if (action === 'undo') undo();
    else if (action === 'erase') erase();
    else if (action === 'note') toggleNotes();
    else if (action === 'hint') hint();
    else if (action === 'check') check();
    else if (action === 'new') newPuzzle(game.difficulty);
    else if (action === 'restart') restart();
    else if (action === 'pause') setPaused(true);
    else if (action === 'resume') setPaused(false);
  });

  const ARROWS: Record<string, [number, number]> = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
  };

  window.addEventListener('keydown', (event) => {
    const el = event.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;

    if (event.key === 'Escape' && paused) { setPaused(false); return; }

    const delta = ARROWS[event.key];
    if (delta) {
      if (paused) return;
      event.preventDefault();
      const current = game.selected < 0 ? 40 : game.selected;
      const row = Math.min(8, Math.max(0, Math.floor(current / 9) + delta[0]));
      const col = Math.min(8, Math.max(0, (current % 9) + delta[1]));
      select(row * 9 + col);
      (board.children[row * 9 + col] as HTMLElement).focus({ preventScroll: true });
      return;
    }

    if (/^[1-9]$/.test(event.key)) {
      if (paused) return;
      event.preventDefault();
      inputDigit(Number(event.key));
      return;
    }

    if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      erase();
      return;
    }

    if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      toggleNotes();
      return;
    }

    if (event.key === 'z' || event.key === 'Z') {
      event.preventDefault();
      undo();
    }
  });

  /* 页面隐藏时把时间落到存档，刷新或切回都不会丢已用时间 */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveNow();
  });
  window.addEventListener('pagehide', () => saveNow());
}

/* ---------------- 存储 ---------------- */

type BestMap = Partial<Record<Difficulty, number>>;

function readBest(): BestMap {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as BestMap;
    const out: BestMap = {};
    for (const d of DIFFS) {
      const v = parsed[d];
      if (typeof v === 'number' && v > 0 && v < 86400) out[d] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function readSave(): SerializedSudoku | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SerializedSudoku;
    if (!parsed || parsed.version !== 1) return null;
    if (!Array.isArray(parsed.puzzle) || parsed.puzzle.length !== 81) return null;
    if (!Array.isArray(parsed.grid) || parsed.grid.length !== 81) return null;
    if (!Array.isArray(parsed.notes) || parsed.notes.length !== 81) return null;
    if (!Array.isArray(parsed.revealed) || parsed.revealed.length !== 81) return null;
    if (!DIFFS.includes(parsed.difficulty)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 隐私模式写入失败时仅影响下次恢复，不影响当前对局 */
  }
}

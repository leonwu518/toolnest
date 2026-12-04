/**
 * 数独对局状态（纯逻辑）：填数、笔记、撤销、提示、错误检测、计分与序列化。
 * 题目生成在 generator.ts，界面在 ui.ts。
 */
import type { Difficulty, Puzzle } from './generator';

export interface SudokuSnapshot {
  grid: number[];
  notes: number[];
  revealed: boolean[];
}

export interface SerializedSudoku {
  version: 1;
  puzzle: number[];
  solution: number[];
  difficulty: Difficulty;
  givens: number;
  grid: number[];
  notes: number[];
  revealed: boolean[];
  elapsedMs: number;
  completed: boolean;
}

const HISTORY_LIMIT = 120;

const rowOf = (i: number): number => (i / 9) | 0;
const colOf = (i: number): number => i % 9;
const boxOf = (i: number): number => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);

/** 同行、同列、同宫的格子索引 */
export function peersOf(index: number): number[] {
  const peers: number[] = [];
  for (let i = 0; i < 81; i += 1) {
    if (i === index) continue;
    if (rowOf(i) === rowOf(index) || colOf(i) === colOf(index) || boxOf(i) === boxOf(index)) {
      peers.push(i);
    }
  }
  return peers;
}

export class SudokuGame {
  readonly puzzle: number[];
  readonly solution: number[];
  readonly difficulty: Difficulty;
  readonly givens: number;

  grid: number[];
  notes: number[];
  revealed: boolean[];
  selected = -1;
  elapsedMs = 0;
  completed = false;

  private history: SudokuSnapshot[] = [];

  constructor(puzzle: Puzzle, restored?: SerializedSudoku | null) {
    this.puzzle = puzzle.puzzle.slice();
    this.solution = puzzle.solution.slice();
    this.difficulty = puzzle.difficulty;
    this.givens = puzzle.givens;
    this.grid = puzzle.puzzle.slice();
    this.notes = new Array(81).fill(0);
    this.revealed = new Array(81).fill(false);

    if (restored && restored.version === 1 && restored.puzzle.length === 81) {
      /* 只接受与当前题目一致、且格子值合法的存档 */
      const samePuzzle = restored.puzzle.every((v, i) => v === this.puzzle[i]);
      if (samePuzzle) {
        this.revealed = restored.revealed.map((v, i) => Boolean(v) && this.puzzle[i] === 0);
        this.grid = restored.grid.map((v, i) => (this.isFixed(i) ? this.puzzle[i] : (v >= 0 && v <= 9 ? v : 0)));
        this.notes = restored.notes.map((n) => (Number.isFinite(n) ? n & 0x3fe : 0));
        this.elapsedMs = Math.max(0, restored.elapsedMs || 0);
      }
    }
    this.completed = this.checkComplete();
  }

  isFixed(index: number): boolean {
    return this.puzzle[index] !== 0 || this.revealed[index] === true;
  }

  isEmpty(index: number): boolean {
    return this.grid[index] === 0;
  }

  valueAt(index: number): number {
    return this.grid[index];
  }

  noteAt(index: number): number {
    return this.notes[index];
  }

  private snapshot(): SudokuSnapshot {
    return { grid: this.grid.slice(), notes: this.notes.slice(), revealed: this.revealed.slice() };
  }

  private pushHistory(): void {
    this.history.push(this.snapshot());
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  /** 填数：只允许空格；清掉该格笔记，并移除同组格子里对应的笔记 */
  setValue(index: number, value: number): boolean {
    if (value < 1 || value > 9) return false;
    if (this.isFixed(index)) return false;
    if (this.grid[index] === value) return false;

    this.pushHistory();
    this.grid[index] = value;
    this.notes[index] = 0;

    const bit = 1 << value;
    for (const peer of peersOf(index)) {
      if (this.grid[peer] === 0) this.notes[peer] &= ~bit;
    }

    this.completed = this.checkComplete();
    return true;
  }

  /** 笔记模式：切换某个候选数字 */
  toggleNote(index: number, value: number): boolean {
    if (value < 1 || value > 9) return false;
    if (this.isFixed(index) || this.grid[index] !== 0) return false;

    this.pushHistory();
    this.notes[index] ^= 1 << value;
    return true;
  }

  erase(index: number): boolean {
    if (this.isFixed(index)) return false;
    if (this.grid[index] === 0 && this.notes[index] === 0) return false;

    this.pushHistory();
    this.grid[index] = 0;
    this.notes[index] = 0;
    this.completed = false;
    return true;
  }

  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.grid = previous.grid;
    this.notes = previous.notes;
    this.revealed = previous.revealed;
    this.completed = this.checkComplete();
    return true;
  }

  /** 提示：优先填当前选中格，否则随机挑一个空格；提示格视为不可编辑 */
  hint(): number {
    let target = this.selected;
    if (target < 0 || this.isFixed(target) || this.grid[target] === this.solution[target]) {
      const empty: number[] = [];
      for (let i = 0; i < 81; i += 1) {
        if (!this.isFixed(i) && this.grid[i] !== this.solution[i]) empty.push(i);
      }
      if (empty.length === 0) return -1;
      target = empty[Math.floor(Math.random() * empty.length)];
    }

    this.pushHistory();
    this.grid[target] = this.solution[target];
    this.notes[target] = 0;
    this.revealed[target] = true;
    this.completed = this.checkComplete();
    return target;
  }

  /** 实时冲突：同一行/列/宫出现重复数字的格子 */
  conflicts(): Set<number> {
    const bad = new Set<number>();
    const groups: number[][] = [];
    for (let r = 0; r < 9; r += 1) groups.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
    for (let c = 0; c < 9; c += 1) groups.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
    for (let b = 0; b < 9; b += 1) {
      const startRow = ((b / 3) | 0) * 3;
      const startCol = (b % 3) * 3;
      const cells: number[] = [];
      for (let dr = 0; dr < 3; dr += 1) for (let dc = 0; dc < 3; dc += 1) cells.push((startRow + dr) * 9 + startCol + dc);
      groups.push(cells);
    }

    for (const group of groups) {
      const seen = new Map<number, number[]>();
      for (const i of group) {
        const v = this.grid[i];
        if (!v) continue;
        const list = seen.get(v) || [];
        list.push(i);
        seen.set(v, list);
      }
      for (const list of seen.values()) {
        if (list.length > 1) list.forEach((i) => bad.add(i));
      }
    }
    return bad;
  }

  /** 检查答案：与解不一致的已填格 */
  wrongCells(): number[] {
    const wrong: number[] = [];
    for (let i = 0; i < 81; i += 1) {
      if (this.grid[i] !== 0 && this.grid[i] !== this.solution[i]) wrong.push(i);
    }
    return wrong;
  }

  filledCount(): number {
    let n = 0;
    for (let i = 0; i < 81; i += 1) if (this.grid[i] !== 0) n += 1;
    return n;
  }

  checkComplete(): boolean {
    for (let i = 0; i < 81; i += 1) {
      if (this.grid[i] !== this.solution[i]) return false;
    }
    return true;
  }

  /** 重来：清空所有填写与笔记，回到初始题目 */
  restart(): void {
    this.history = [];
    this.grid = this.puzzle.slice();
    this.notes = new Array(81).fill(0);
    this.revealed = new Array(81).fill(false);
    this.elapsedMs = 0;
    this.completed = false;
    this.selected = -1;
  }

  serialize(elapsedMs: number): SerializedSudoku {
    return {
      version: 1,
      puzzle: this.puzzle.slice(),
      solution: this.solution.slice(),
      difficulty: this.difficulty,
      givens: this.givens,
      grid: this.grid.slice(),
      notes: this.notes.slice(),
      revealed: this.revealed.slice(),
      elapsedMs,
      completed: this.completed,
    };
  }
}

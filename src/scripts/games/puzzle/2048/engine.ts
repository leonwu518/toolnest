/**
 * 2048 游戏引擎（纯逻辑，不接触 DOM）
 *
 * 设计要点：
 * - 棋盘状态是带 id 的棋子列表，UI 才能把「同一个棋子」从旧位置动到新位置做动画。
 * - move() 一次性返回移动结果：新棋子、得分、合并记录、是否移动、是否胜利/结束。
 *   不合法（任何棋子都没动）时不生成新棋子，这是 2048 的核心规则。
 * - 随机源可注入，测试里用确定性 rng 复现盘面。
 */

export type Direction = 'up' | 'down' | 'left' | 'right';

export const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

export interface Tile {
  id: number;
  value: number;
  row: number;
  col: number;
}

export interface Merge {
  /** 合并后保留的棋子 id */
  keptId: number;
  /** 被吞掉的棋子 id，UI 用它把旧元素滑到目标格再移除 */
  removedId: number;
  row: number;
  col: number;
  /** 合并后的数值 */
  value: number;
}

export interface MoveOutcome {
  tiles: Tile[];
  gained: number;
  moved: boolean;
  merges: Merge[];
  spawned: Tile | null;
  won: boolean;
  over: boolean;
}

export interface Snapshot {
  tiles: Tile[];
  score: number;
}

export interface EngineOptions {
  size?: number;
  rng?: () => number;
  /** 胜利线，默认 2048 */
  target?: number;
}

const WIN_TARGET = 2048;

const cloneTiles = (tiles: readonly Tile[]): Tile[] => tiles.map((t) => ({ ...t }));

export class Game2048 {
  readonly size: number;
  readonly target: number;
  private rng: () => number;
  private nextId = 1;
  private tiles: Tile[] = [];
  private score = 0;
  private prev: Snapshot | null = null;

  constructor(options: EngineOptions = {}) {
    this.size = options.size ?? 4;
    this.target = options.target ?? WIN_TARGET;
    this.rng = options.rng ?? Math.random;
    this.reset();
  }

  /** 新开一局：清空棋盘，放两枚棋子 */
  reset(): void {
    this.tiles = [];
    this.score = 0;
    this.prev = null;
    this.nextId = 1;
    this.spawn();
    this.spawn();
  }

  getTiles(): Tile[] {
    return cloneTiles(this.tiles);
  }

  getScore(): number {
    return this.score;
  }

  /** 是否还有可撤销的一步 */
  canUndo(): boolean {
    return this.prev !== null;
  }

  /** 是否已达成目标（2048） */
  hasWon(): boolean {
    return this.tiles.some((t) => t.value >= this.target);
  }

  /** 是否已无路可走 */
  isOver(): boolean {
    return !this.canMove();
  }

  /** 棋盘是否还有空格 */
  private freeCells(): Array<{ row: number; col: number }> {
    const occupied = new Set(this.tiles.map((t) => t.row * this.size + t.col));
    const cells: Array<{ row: number; col: number }> = [];
    for (let i = 0; i < this.size * this.size; i += 1) {
      if (!occupied.has(i)) cells.push({ row: Math.floor(i / this.size), col: i % this.size });
    }
    return cells;
  }

  /** 在随机空格放一枚 2（90%）或 4（10%） */
  private spawn(): Tile | null {
    const free = this.freeCells();
    if (free.length === 0) return null;
    const pick = free[Math.min(free.length - 1, Math.floor(this.rng() * free.length))];
    const value = this.rng() < 0.9 ? 2 : 4;
    const tile: Tile = { id: this.nextId, value, row: pick.row, col: pick.col };
    this.nextId += 1;
    this.tiles.push(tile);
    return tile;
  }

  /** 是否存在合法移动（空格，或相邻同值） */
  canMove(): boolean {
    if (this.tiles.length < this.size * this.size) return true;
    const grid = new Map<number, number>();
    for (const t of this.tiles) grid.set(t.row * this.size + t.col, t.value);
    for (let row = 0; row < this.size; row += 1) {
      for (let col = 0; col < this.size; col += 1) {
        const v = grid.get(row * this.size + col);
        if (v === undefined) return true;
        const right = col + 1 < this.size ? grid.get(row * this.size + col + 1) : undefined;
        const down = row + 1 < this.size ? grid.get((row + 1) * this.size + col) : undefined;
        if (v === right || v === down) return true;
      }
    }
    return false;
  }

  /**
   * 朝四个方向之一移动。返回值同时描述动画所需信息：
   * merges 里的 removedId 要从旧位置滑向 (row, col) 再消失。
   */
  move(dir: Direction): MoveOutcome {
    const horizontal = dir === 'left' || dir === 'right';
    const forward = dir === 'left' || dir === 'up';

    const lines: Tile[][] = Array.from({ length: this.size }, () => []);
    for (const tile of this.tiles) {
      lines[horizontal ? tile.row : tile.col].push(tile);
    }

    const next: Tile[] = [];
    const merges: Merge[] = [];
    let gained = 0;
    let moved = false;

    for (let lineIndex = 0; lineIndex < this.size; lineIndex += 1) {
      const line = lines[lineIndex].slice().sort((a, b) => {
        const pa = horizontal ? a.col : a.row;
        const pb = horizontal ? b.col : b.row;
        return forward ? pa - pb : pb - pa;
      });

      let slot = 0;
      let lastIndex = -1;
      let lastMerged = false;

      for (const tile of line) {
        const at = forward ? slot : this.size - 1 - slot;
        const row = horizontal ? lineIndex : at;
        const col = horizontal ? at : lineIndex;

        const canMerge =
          lastIndex >= 0 &&
          !lastMerged &&
          next[lastIndex].value === tile.value;

        if (canMerge) {
          const kept = next[lastIndex];
          const merged: Tile = { id: kept.id, value: kept.value * 2, row: kept.row, col: kept.col };
          next[lastIndex] = merged;
          merges.push({
            keptId: kept.id,
            removedId: tile.id,
            row: merged.row,
            col: merged.col,
            value: merged.value,
          });
          gained += merged.value;
          lastMerged = true;
          moved = true;
          continue;
        }

        const placed: Tile = { id: tile.id, value: tile.value, row, col };
        next.push(placed);
        lastIndex = next.length - 1;
        lastMerged = false;
        slot += 1;
        if (placed.row !== tile.row || placed.col !== tile.col) moved = true;
      }
    }

    if (!moved) {
      /* 不合法移动：棋盘、分数、撤销栈都不动，也不生成新数字 */
      return {
        tiles: this.getTiles(),
        gained: 0,
        moved: false,
        merges: [],
        spawned: null,
        won: this.hasWon(),
        over: !this.canMove(),
      };
    }

    this.prev = { tiles: cloneTiles(this.tiles), score: this.score };
    this.tiles = next;
    this.score += gained;
    const spawned = this.spawn();

    return {
      tiles: this.getTiles(),
      gained,
      moved: true,
      merges,
      spawned,
      won: this.hasWon(),
      over: !this.canMove(),
    };
  }

  /** 撤销上一步（含移动与生成的棋子）。只保留一步。 */
  undo(): { tiles: Tile[]; score: number } | null {
    if (!this.prev) return null;
    this.tiles = cloneTiles(this.prev.tiles);
    this.score = this.prev.score;
    this.prev = null;
    return { tiles: this.getTiles(), score: this.score };
  }

  /** 直接摆盘（测试与调试用）。不影响撤销栈。 */
  loadTiles(list: Array<{ value: number; row: number; col: number }>, score = 0): void {
    this.tiles = list.map((t) => ({ id: this.nextId++, value: t.value, row: t.row, col: t.col }));
    this.score = score;
    this.prev = null;
  }
}

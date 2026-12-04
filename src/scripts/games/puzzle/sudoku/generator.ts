/**
 * 数独生成器：完整解 → 随机挖空 → 每次挖空后用求解器验证唯一解。
 *
 * 为什么不用「固定题库 + 随机旋转」：那样同一道题会反复出现，且难度不可控。
 * 这里每次都从空盘随机生成完整解，再逐格挖空；任何一次挖空只要导致多解或无解
 * 就立即回填。因此最终题目一定「有解且唯一」，难度由保留提示数控制。
 */

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

/** 每档保留的提示数（givens）。空格越多越难。 */
export const GIVENS_TARGET: Record<Difficulty, number> = {
  easy: 40,
  medium: 34,
  hard: 29,
  expert: 25,
};

export interface Puzzle {
  puzzle: number[];
  solution: number[];
  difficulty: Difficulty;
  givens: number;
}

const ALL = 0b1111111110; /* 第 1..9 位 */

const popcount = (n: number): number => {
  let count = 0;
  let v = n;
  while (v) { v &= v - 1; count += 1; }
  return count;
};

const rowOf = (i: number): number => (i / 9) | 0;
const colOf = (i: number): number => i % 9;
const boxOf = (i: number): number => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);

export function isValidGrid(grid: readonly number[]): boolean {
  if (grid.length !== 81) return false;
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i += 1) {
    const v = grid[i];
    if (!v) continue;
    if (v < 1 || v > 9) return false;
    const bit = 1 << v;
    if (rows[rowOf(i)] & bit) return false;
    if (cols[colOf(i)] & bit) return false;
    if (boxes[boxOf(i)] & bit) return false;
    rows[rowOf(i)] |= bit;
    cols[colOf(i)] |= bit;
    boxes[boxOf(i)] |= bit;
  }
  return true;
}

/** 计数解，最多数到 limit（默认 2）。用于「是否有唯一解」的判定。 */
export function countSolutions(grid: readonly number[], limit = 2): number {
  const cells = grid.slice();
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);

  for (let i = 0; i < 81; i += 1) {
    const v = cells[i];
    if (!v) continue;
    const bit = 1 << v;
    if ((rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]) & bit) return 0;
    rows[rowOf(i)] |= bit;
    cols[colOf(i)] |= bit;
    boxes[boxOf(i)] |= bit;
  }

  let found = 0;

  const search = (): void => {
    if (found >= limit) return;

    /* MRV：先填候选最少的格子，把搜索树压到最小 */
    let target = -1;
    let targetMask = 0;
    let targetCount = 10;
    for (let i = 0; i < 81; i += 1) {
      if (cells[i]) continue;
      const mask = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
      const n = popcount(mask);
      if (n === 0) return;
      if (n < targetCount) {
        targetCount = n;
        target = i;
        targetMask = mask;
        if (n === 1) break;
      }
    }

    if (target === -1) { found += 1; return; }

    const r = rowOf(target);
    const c = colOf(target);
    const b = boxOf(target);
    for (let v = 1; v <= 9; v += 1) {
      const bit = 1 << v;
      if (!(targetMask & bit)) continue;
      cells[target] = v;
      rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      search();
      cells[target] = 0;
      rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
      if (found >= limit) return;
    }
  };

  search();
  return found;
}

/** 求一个解（用于提示与校验）。无解返回 null。 */
export function solve(grid: readonly number[]): number[] | null {
  const cells = grid.slice();
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);

  for (let i = 0; i < 81; i += 1) {
    const v = cells[i];
    if (!v) continue;
    const bit = 1 << v;
    if ((rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]) & bit) return null;
    rows[rowOf(i)] |= bit; cols[colOf(i)] |= bit; boxes[boxOf(i)] |= bit;
  }

  const search = (): boolean => {
    let target = -1;
    let targetMask = 0;
    let targetCount = 10;
    for (let i = 0; i < 81; i += 1) {
      if (cells[i]) continue;
      const mask = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
      const n = popcount(mask);
      if (n === 0) return false;
      if (n < targetCount) { targetCount = n; target = i; targetMask = mask; if (n === 1) break; }
    }
    if (target === -1) return true;

    const r = rowOf(target); const c = colOf(target); const b = boxOf(target);
    for (let v = 1; v <= 9; v += 1) {
      const bit = 1 << v;
      if (!(targetMask & bit)) continue;
      cells[target] = v;
      rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      if (search()) return true;
      cells[target] = 0;
      rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
    }
    return false;
  };

  return search() ? cells : null;
}

/** 生成一个完整合法盘面（随机回溯） */
export function generateSolution(rng: () => number = Math.random): number[] {
  const cells = new Array(81).fill(0);
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);

  const search = (): boolean => {
    let target = -1;
    let targetMask = 0;
    let targetCount = 10;
    for (let i = 0; i < 81; i += 1) {
      if (cells[i]) continue;
      const mask = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
      const n = popcount(mask);
      if (n === 0) return false;
      if (n < targetCount) { targetCount = n; target = i; targetMask = mask; if (n === 1) break; }
    }
    if (target === -1) return true;

    const r = rowOf(target);
    const c = colOf(target);
    const b = boxOf(target);
    const candidates: number[] = [];
    for (let v = 1; v <= 9; v += 1) if (targetMask & (1 << v)) candidates.push(v);

    /* Fisher–Yates 打乱，保证每次生成的盘不同 */
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }

    for (const v of candidates) {
      const bit = 1 << v;
      cells[target] = v;
      rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      if (search()) return true;
      cells[target] = 0;
      rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
    }
    return false;
  };

  search();
  return cells;
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * 生成某一难度的题目。
 *
 * 做法：随机解 → 按随机顺序逐格清空 → 每次清空都要求「仍只有唯一解」。
 * 达到目标提示数即停；若这一盘挖不到目标（受盘面限制），重开新盘再试，
 * 最多 3 次，取提示数最少的一盘。任何情况下都不会返回多解题目。
 */
export function generatePuzzle(
  difficulty: Difficulty = 'medium',
  rng: () => number = Math.random,
): Puzzle {
  const target = GIVENS_TARGET[difficulty];
  let best: Puzzle | null = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const solution = generateSolution(rng);
    const puzzle = solution.slice();
    let givens = 81;

    const order = shuffle(Array.from({ length: 81 }, (_, i) => i), rng);

    for (const index of order) {
      if (givens <= target) break;
      const backup = puzzle[index];
      puzzle[index] = 0;
      if (countSolutions(puzzle, 2) === 1) {
        givens -= 1;
      } else {
        puzzle[index] = backup;
      }
    }

    const candidate: Puzzle = { puzzle, solution, difficulty, givens };
    if (!best || candidate.givens < best.givens) best = candidate;
    if (givens <= target) break;
  }

  return best as Puzzle;
}

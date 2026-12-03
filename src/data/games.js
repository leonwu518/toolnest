/**
 * 棋类游戏注册表（唯一真相源）
 *
 * 新增一款棋 = 在这里加一条；路由、卡片、sitemap 自动跟随。
 * 与工具计数的关系：游戏不计入 toolCount（游戏是独立栏目，不是"工具"）。
 *
 * 字段：
 *   slug      URL 段，同时用于 /games/<slug>/
 *   category  board / puzzle（预留分类，当前只有 board）
 *   icon      icons.json 里的图标名（仅用于卡片，棋盘由 SVG 绘制）
 *   accent    卡片配色
 *   order     显示顺序
 *   status    live 才生成页面并进 sitemap；planned 只列不生成
 *   updatedAt 内容修订日期
 */

export const GAMES_CATEGORIES = [
  { id: 'board', order: 1 },
  { id: 'puzzle', order: 2 },
];

export const GAMES = [
  {
    slug: 'chinese-chess',
    name: { en: 'Chinese Chess', zh: '中国象棋' },
    category: 'board',
    icon: 'star',
    accent: 'red',
    order: 1,
    status: 'live',
    mode: 'local', // local = 本地双人；ai 为第二阶段
    updatedAt: '2026-12-03',
  },
  {
    slug: 'go',
    name: { en: 'Go', zh: '围棋' },
    category: 'board',
    icon: 'circle-dot',
    accent: 'blue',
    order: 2,
    status: 'planned',
    note: { en: 'Planned: full 19x19 rules and ko handling.', zh: '规划中：完整 19 路规则与劫争处理。' },
  },
  {
    slug: 'gomoku',
    name: { en: 'Gomoku', zh: '五子棋' },
    category: 'board',
    icon: 'table',
    accent: 'violet',
    order: 3,
    status: 'planned',
    note: { en: 'Planned: freestyle and standard rule sets.', zh: '规划中：自由规则与标准规则。' },
  },
  {
    slug: 'chess',
    name: { en: 'Chess', zh: '国际象棋' },
    category: 'board',
    icon: 'layers',
    accent: 'amber',
    order: 4,
    status: 'planned',
    note: { en: 'Planned: full FIDE rules.', zh: '规划中：完整国际象棋规则。' },
  },
];

export const liveGames = GAMES.filter((g) => g.status === 'live');
export const plannedGames = GAMES.filter((g) => g.status === 'planned');
export const gameBySlug = Object.fromEntries(GAMES.map((g) => [g.slug, g]));
export const activeGameCategories = GAMES_CATEGORIES.filter(
  (c) => GAMES.some((g) => g.category === c.id && g.status === 'live'),
);

/**
 * Learn 板块结构数据
 *
 * 只描述「有哪些内容中心、分成哪些方向、哪几个已经有页面」，
 * 文案全部在 src/i18n/learn-en.js / learn-zh.js，模板里不硬编码文字。
 *
 * status 的语义：
 *   live  已经有正式页面，卡片可点击
 *   soon  还没有内容，只做为分类占位，不生成页面、不进 sitemap
 *
 * 这条规则是硬约束：目录里出现 status: 'soon' 的条目，模板渲染成不可点击的
 * 「即将上线」卡片，绝不会生成 href——没有内容的页面一旦被收录就是薄内容。
 *
 * 后续文章怎么接：
 *   知识分享与家庭教育的正文走 Astro Content Collections（src/content/knowledge/、
 *   src/content/family/），本文件只维护分类元数据。分类页在文章数达到 3 篇以上时
 *   才由 getStaticPaths 生成，并把 status 改为 live；未达标的分类继续保持 soon。
 *   这样「有页面」和「有内容」永远不会脱节。
 */

/** 三个二级内容中心（Learn 首页三张主卡） */
export const LEARN_CENTERS = [
  { id: 'education', icon: 'graduation-cap', accent: '#2563eb', path: 'learn/education', status: 'live', order: 1 },
  { id: 'knowledge', icon: 'book-open',      accent: '#059669', path: 'learn/knowledge', status: 'live', order: 2 },
  { id: 'family',    icon: 'users',          accent: '#d97706', path: 'learn/family',    status: 'live', order: 3 },
];

/**
 * Education 学科入口
 * group: subject = 学科方向；support = 支撑资源（在线课程 / 教学资源）
 * 只有 coding 一条已经有正式栏目页，其余保持 soon，不做空白 SEO 页。
 */
export const EDUCATION_SUBJECTS = [
  { id: 'chinese',  icon: 'book-open',       accent: '#dc2626', group: 'subject', status: 'soon', order: 1 },
  { id: 'english',  icon: 'languages',       accent: '#2563eb', group: 'subject', status: 'soon', order: 2 },
  { id: 'math',     icon: 'calculator',      accent: '#7c3aed', group: 'subject', status: 'soon', order: 3 },
  { id: 'science',  icon: 'flask-conical',   accent: '#0891b2', group: 'subject', status: 'soon', order: 4 },
  { id: 'coding',   icon: 'code',            accent: '#059669', group: 'subject', status: 'live', path: 'learn/education/coding', order: 5 },
  { id: 'robotics', icon: 'bot',             accent: '#ea580c', group: 'subject', status: 'soon', order: 6 },
  { id: 'arts',     icon: 'palette',         accent: '#db2777', group: 'subject', status: 'soon', order: 7 },
  { id: 'courses',  icon: 'monitor',         accent: '#4f46e5', group: 'support', status: 'soon', order: 8 },
  { id: 'teaching', icon: 'graduation-cap',  accent: '#0d9488', group: 'support', status: 'soon', order: 9 },
];

/** Coding & Computer Science 预留的七个方向（教育页展示，正式内容在 Coding 栏目页） */
export const CODING_PLAN = [
  { id: 'kids',     icon: 'sparkles',        accent: '#d97706', order: 1 },
  { id: 'python',   icon: 'braces',          accent: '#2563eb', order: 2 },
  { id: 'web',      icon: 'globe',           accent: '#0891b2', order: 3 },
  { id: 'cpp',      icon: 'binary',          accent: '#7c3aed', order: 4 },
  { id: 'cs',       icon: 'graduation-cap',  accent: '#4f46e5', order: 5 },
  { id: 'ai',       icon: 'lightbulb',       accent: '#059669', order: 6 },
  { id: 'robotics', icon: 'wrench',          accent: '#dc2626', order: 7 },
];

/** Knowledge Hub 分类（全部为占位，等原创文章到位再开页面） */
export const KNOWLEDGE_CATEGORIES = [
  { id: 'science',   icon: 'flask-conical', accent: '#0891b2', status: 'soon', order: 1 },
  { id: 'history',   icon: 'history',       accent: '#b45309', status: 'soon', order: 2 },
  { id: 'nature',    icon: 'globe',         accent: '#059669', status: 'soon', order: 3 },
  { id: 'life',      icon: 'lightbulb',     accent: '#d97706', status: 'soon', order: 4 },
  { id: 'finance',   icon: 'wallet',        accent: '#2563eb', status: 'soon', order: 5 },
  { id: 'reading',   icon: 'book-open',     accent: '#7c3aed', status: 'soon', order: 6 },
];

/** Family & Parenting 分类（同上，占位） */
export const FAMILY_CATEGORIES = [
  { id: 'parenting',  icon: 'heart',        accent: '#db2777', status: 'soon', order: 1 },
  { id: 'parentChild',icon: 'users',        accent: '#2563eb', status: 'soon', order: 2 },
  { id: 'homework',   icon: 'notebook-pen', accent: '#0891b2', status: 'soon', order: 3 },
  { id: 'readingHabit', icon: 'book-open',  accent: '#7c3aed', status: 'soon', order: 4 },
  { id: 'development',icon: 'baby',         accent: '#059669', status: 'soon', order: 5 },
  { id: 'activities', icon: 'sparkles',     accent: '#d97706', status: 'soon', order: 6 },
];

/** Family 栏目以后要加的东西，只在页面上承诺方向，不建页 */
export const FAMILY_FUTURE = [
  { id: 'parentJournal' },
  { id: 'learningNotes' },
  { id: 'readingNotes' },
  { id: 'familyProjects' },
  { id: 'resources' },
];

/** 按 group 取学科（subject / support） */
export function subjectsByGroup(group) {
  return EDUCATION_SUBJECTS.filter((s) => s.group === group).sort((a, b) => a.order - b.order);
}

/** 已上线条目数，页面用来显示进度而不是空承诺 */
export const liveSubjectCount = EDUCATION_SUBJECTS.filter((s) => s.status === 'live').length;

/**
 * Coding & Computer Science 编程教育栏目数据（阶段二：统一资源数据结构）
 *
 * 设计原则：
 * 1. 本文件只放「结构字段」与「语言无关的客观事实」；
 *    所有可读文本（name / description / recommendedFor）在 i18n/coding-{en,zh}.js，
 *    通过 id 关联，保证中英文分开管理、不重复硬编码。
 * 2. 不虚构。价格、年龄、语言等无法确证的信息，用 'unverified' 或保守值表达，
 *    页面统一显示「待核实 / To verify」。
 * 3. 每个资源有稳定 id，可扩展出独立介绍页 /learn/education/coding/<id>/；
 *    本阶段只做列表卡片，不批量生成子页面。
 *
 * 字段（14 项）：
 *   name                 —— i18n（按语言）
 *   url                  —— 官方链接
 *   category             —— 对应六大方向：kids/python/web/cs/ai/robotics
 *   description          —— i18n
 *   targetAudience       —— 数组：kids/teens/adults（基于各站公开定位的保守判断）
 *   difficulty           —— beginner / intermediate / advanced
 *   languages            —— 数组：'en' 必有；'multi' 表示提供多语言界面（细则见官网）
 *   freeOrPaid           —— free / freemium / paid
 *   registrationRequired —— no / optional / required / unverified
 *   recommendedFor       —— i18n
 *   officialWebsite      —— 是否为官方站（本批均为 true）
 *   lastVerified         —— 链接可达性核查日期；'unverified' 表示未能核验
 *   featured             —— 是否精选
 */

/* 六大学习方向：卡片顺序即 order */
export const CODING_TRACKS = [
  { id: 'kids',      icon: 'sparkles',       accent: '#d97706', order: 1 },
  { id: 'python',    icon: 'braces',         accent: '#2563eb', order: 2 },
  { id: 'web',       icon: 'globe',          accent: '#0891b2', order: 3 },
  { id: 'cs',        icon: 'graduation-cap', accent: '#7c3aed', order: 4 },
  { id: 'robotics',  icon: 'wrench',         accent: '#dc2626', order: 5 },
  { id: 'ai',        icon: 'lightbulb',      accent: '#059669', order: 6 },
];

/* 精选学习路径：每条路径若干步骤，步骤文案在 i18n */
export const LEARNING_PATHS = [
  { id: 'beginner', icon: 'circle-check', accent: '#2563eb', order: 1 },
  { id: 'webdev',   icon: 'monitor',      accent: '#0891b2', order: 2 },
  { id: 'aifirst',  icon: 'sparkles',     accent: '#059669', order: 3 },
];

/* 首批编程学习资源（12 个，官方链接优先）
 *
 * lastVerified 说明：'2026-12-05' 为本次构建环境的链接核查日期，
 * 其中 11 个返回 200/正常重定向；Google ML Crash Course 在构建沙盒网络受限
 * （返回 000），故其 lastVerified 记为 'unverified'，页面显示「待核实」。 */
export const CODING_RESOURCES = [
  {
    id: 'scratch',
    url: 'https://scratch.mit.edu/',
    category: 'kids',
    targetAudience: ['kids', 'teens'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: true,
    icon: 'sparkles',
    accent: '#d97706',
    order: 1,
  },
  {
    id: 'codeorg',
    url: 'https://code.org/',
    category: 'kids',
    targetAudience: ['kids', 'teens'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'graduation-cap',
    accent: '#d97706',
    order: 2,
  },
  {
    id: 'blockly-games',
    url: 'https://blockly.games/',
    category: 'kids',
    targetAudience: ['kids', 'teens'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'free',
    registrationRequired: 'no',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'sparkles',
    accent: '#d97706',
    order: 3,
  },
  {
    id: 'khan-academy',
    url: 'https://www.khanacademy.org/computing',
    category: 'cs',
    targetAudience: ['kids', 'teens', 'adults'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: true,
    icon: 'graduation-cap',
    accent: '#7c3aed',
    order: 4,
  },
  {
    id: 'python-tutorial',
    url: 'https://docs.python.org/3/tutorial/',
    category: 'python',
    targetAudience: ['teens', 'adults'],
    difficulty: 'intermediate',
    languages: ['en'],
    freeOrPaid: 'free',
    registrationRequired: 'no',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'braces',
    accent: '#2563eb',
    order: 5,
  },
  {
    id: 'freecodecamp',
    url: 'https://www.freecodecamp.org/',
    category: 'web',
    targetAudience: ['teens', 'adults'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: true,
    icon: 'globe',
    accent: '#0891b2',
    order: 6,
  },
  {
    id: 'odin-project',
    url: 'https://www.theodinproject.com/',
    category: 'web',
    targetAudience: ['adults'],
    difficulty: 'intermediate',
    languages: ['en'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'globe',
    accent: '#0891b2',
    order: 7,
  },
  {
    id: 'w3schools',
    url: 'https://www.w3schools.com/',
    category: 'web',
    targetAudience: ['teens', 'adults'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'freemium',
    registrationRequired: 'no',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'globe',
    accent: '#0891b2',
    order: 8,
  },
  {
    id: 'cs50',
    url: 'https://cs50.harvard.edu/x/',
    category: 'cs',
    targetAudience: ['adults'],
    difficulty: 'intermediate',
    languages: ['en'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: true,
    icon: 'graduation-cap',
    accent: '#7c3aed',
    order: 9,
  },
  {
    id: 'mit-ocw',
    url: 'https://ocw.mit.edu/',
    category: 'cs',
    targetAudience: ['adults'],
    difficulty: 'advanced',
    languages: ['en'],
    freeOrPaid: 'free',
    registrationRequired: 'no',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'graduation-cap',
    accent: '#7c3aed',
    order: 10,
  },
  {
    id: 'google-ml',
    url: 'https://developers.google.com/machine-learning/crash-course',
    category: 'ai',
    targetAudience: ['adults'],
    difficulty: 'intermediate',
    languages: ['en'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: 'unverified',
    featured: true,
    icon: 'lightbulb',
    accent: '#059669',
    order: 11,
  },
  {
    id: 'makecode',
    url: 'https://makecode.com/',
    category: 'robotics',
    targetAudience: ['kids', 'teens'],
    difficulty: 'beginner',
    languages: ['en', 'multi'],
    freeOrPaid: 'free',
    registrationRequired: 'optional',
    officialWebsite: true,
    lastVerified: '2026-12-05',
    featured: false,
    icon: 'wrench',
    accent: '#dc2626',
    order: 12,
  },
];

export const trackById = Object.fromEntries(CODING_TRACKS.map((t) => [t.id, t]));
export const resourceById = Object.fromEntries(CODING_RESOURCES.map((r) => [r.id, r]));

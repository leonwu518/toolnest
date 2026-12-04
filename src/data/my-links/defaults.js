/**
 * My Links 默认分类、二级分类与标签
 *
 * 这些是「首次打开时写入 IndexedDB 的种子」，不是静态数据源：
 * 用户可以增删改名与排序，之后一律以浏览器里的记录为准。
 * 分类 id 用短横线小写，与公开导航（directory / education）的 id 分命名空间，
 * 避免第六阶段导出公开候选时串类。
 */

export const CATEGORIES = [
  {
    id: 'ai-technology', name: 'AI & Technology', nameZh: 'AI 与科技', icon: 'sparkles', order: 1,
    subcategories: [
      { id: 'ai-chat', name: 'AI Chat', nameZh: 'AI 对话' },
      { id: 'ai-image', name: 'AI Image', nameZh: 'AI 绘图' },
      { id: 'ai-video', name: 'AI Video', nameZh: 'AI 视频' },
      { id: 'ai-audio', name: 'AI Audio', nameZh: 'AI 音频' },
      { id: 'ai-coding', name: 'AI Coding', nameZh: 'AI 编程' },
      { id: 'developer-tools', name: 'Developer Tools', nameZh: '开发工具' },
      { id: 'automation', name: 'Automation', nameZh: '自动化' },
    ],
  },
  {
    id: 'education-learning', name: 'Education & Learning', nameZh: '教育与学习', icon: 'graduation-cap', order: 2,
    subcategories: [
      { id: 'online-courses', name: 'Online Courses', nameZh: '在线课程' },
      { id: 'kids-learning', name: 'Kids Learning', nameZh: '儿童学习' },
      { id: 'english-learning', name: 'English Learning', nameZh: '英语学习' },
      { id: 'math-learning', name: 'Math Learning', nameZh: '数学学习' },
      { id: 'science', name: 'Science', nameZh: '科学' },
      { id: 'reading', name: 'Reading', nameZh: '阅读' },
      { id: 'coding', name: 'Coding', nameZh: '编程' },
      { id: 'teaching-resources', name: 'Teaching Resources', nameZh: '教学资源' },
    ],
  },
  {
    id: 'productivity-office', name: 'Productivity & Office', nameZh: '效率与办公', icon: 'briefcase', order: 3,
    subcategories: [
      { id: 'documents', name: 'Documents', nameZh: '文档' },
      { id: 'spreadsheets', name: 'Spreadsheets', nameZh: '表格' },
      { id: 'pdf-tools', name: 'PDF Tools', nameZh: 'PDF 工具' },
      { id: 'notes', name: 'Notes', nameZh: '笔记' },
      { id: 'cloud-storage', name: 'Cloud Storage', nameZh: '云存储' },
      { id: 'project-management', name: 'Project Management', nameZh: '项目管理' },
    ],
  },
  {
    id: 'design-creative', name: 'Design & Creative', nameZh: '设计与创意', icon: 'palette', order: 4,
    subcategories: [
      { id: 'image-editing', name: 'Image Editing', nameZh: '图片编辑' },
      { id: 'photography', name: 'Photography', nameZh: '摄影' },
      { id: 'video-editing', name: 'Video Editing', nameZh: '视频剪辑' },
      { id: 'fonts', name: 'Fonts', nameZh: '字体' },
      { id: 'design-assets', name: 'Design Assets', nameZh: '设计素材' },
      { id: '3d-design', name: '3D Design', nameZh: '3D 设计' },
    ],
  },
  {
    id: 'search-information', name: 'Search & Information', nameZh: '搜索与信息', icon: 'search', order: 5,
    subcategories: [
      { id: 'search-engines', name: 'Search Engines', nameZh: '搜索引擎' },
      { id: 'encyclopedia', name: 'Encyclopedia', nameZh: '百科' },
      { id: 'news', name: 'News', nameZh: '新闻' },
      { id: 'research', name: 'Research', nameZh: '研究' },
      { id: 'data-resources', name: 'Data Resources', nameZh: '数据资源' },
    ],
  },
  {
    id: 'business-commerce', name: 'Business & E-commerce', nameZh: '商业与电商', icon: 'chart-line', order: 6,
    subcategories: [
      { id: 'e-commerce', name: 'E-commerce', nameZh: '电商平台' },
      { id: 'cross-border-trade', name: 'Cross-border Trade', nameZh: '跨境贸易' },
      { id: 'product-research', name: 'Product Research', nameZh: '选品调研' },
      { id: 'marketing', name: 'Marketing', nameZh: '营销' },
      { id: 'social-media', name: 'Social Media', nameZh: '社交媒体' },
      { id: 'website-building', name: 'Website Building', nameZh: '建站' },
    ],
  },
  {
    id: 'life-hobbies', name: 'Life & Hobbies', nameZh: '生活与爱好', icon: 'heart', order: 7,
    subcategories: [
      { id: 'photography-life', name: 'Photography', nameZh: '摄影' },
      { id: 'travel', name: 'Travel', nameZh: '旅行' },
      { id: 'music', name: 'Music', nameZh: '音乐' },
      { id: 'games', name: 'Games', nameZh: '游戏' },
      { id: 'maps', name: 'Maps', nameZh: '地图' },
      { id: 'lifestyle', name: 'Lifestyle', nameZh: '生活方式' },
    ],
  },
  {
    id: 'family-parenting', name: 'Family & Parenting', nameZh: '家庭与育儿', icon: 'house', order: 8,
    subcategories: [
      { id: 'parenting', name: 'Parenting', nameZh: '育儿' },
      { id: 'childrens-reading', name: "Children's Reading", nameZh: '儿童阅读' },
      { id: 'family-learning', name: 'Family Learning', nameZh: '亲子学习' },
      { id: 'learning-materials', name: 'Learning Materials', nameZh: '学习材料' },
      { id: 'family-activities', name: 'Family Activities', nameZh: '亲子活动' },
    ],
  },
];

export const TAGS = [
  { id: 'favorite', name: 'Favorite', nameZh: '收藏', tone: 'amber' },
  { id: 'frequently-used', name: 'Frequently Used', nameZh: '常用', tone: 'blue' },
  { id: 'free', name: 'Free', nameZh: '免费', tone: 'green' },
  { id: 'paid', name: 'Paid', nameZh: '付费', tone: 'slate' },
  { id: 'chinese-supported', name: 'Chinese Supported', nameZh: '支持中文', tone: 'red' },
  { id: 'global', name: 'Global', nameZh: '国际', tone: 'blue' },
  { id: 'ai', name: 'AI', nameZh: 'AI', tone: 'violet' },
  { id: 'family-friendly', name: 'Family Friendly', nameZh: '适合家庭', tone: 'green' },
  { id: 'new', name: 'New', nameZh: '新发现', tone: 'amber' },
  { id: 'to-review', name: 'To Review', nameZh: '待体验', tone: 'slate' },
];

/** 写入种子时用的深拷贝，避免 UI 修改直接污染模块常量 */
export const defaultCategories = () => JSON.parse(JSON.stringify(CATEGORIES));
export const defaultTags = () => JSON.parse(JSON.stringify(TAGS));

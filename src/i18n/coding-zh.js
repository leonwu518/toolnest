/**
 * Coding & Computer Science 栏目中文文案（中文内容支持）
 * 键结构与 coding-en.js 完全一致，缺失键由 getDict 的英文兜底覆盖。
 */

export const nav = {
  coding: '编程与计算机',
};

export const codingIndex = {
  name: '编程与计算机科学',
  h1: '学习编程与计算机科学',
  title: '学习编程与计算机科学 — 免费学习路径与资源 | ToolWild',
  desc: '学习编程的精选起点：少儿编程、Python、Web 开发、计算机科学、机器人与人工智能，附免费学习路径和推荐网站。',
  lead: '编程是靠动手练出来的技能。这里汇集了最实用的免费资源和清晰的学习路径——从孩子的第一个 Scratch 作品到你的第一个神经网络——让你选好方向，今天就开始。',

  crumbHome: '首页',
  startTitle: '选择你的方向',
  startNote: '六条方向，一站集齐。每张卡片都可在下方找到对应的精选免费资源。',

  tracks: {
    kids: {
      name: '少儿编程',
      tagline: '用有趣的方式，帮孩子迈出逻辑与问题解决的第一步。',
      points: ['用 Scratch 进行积木式编程', '可视化谜题与游戏设计', '零阅读、零打字也能上手'],
    },
    python: {
      name: 'Python 学习',
      tagline: '易读又通用的第一门语言，适合自动化、数据处理和更多领域。',
      points: ['语法友好，适合初学者', '自动化日常重复任务', '通往数据科学与 AI 的基础'],
    },
    web: {
      name: 'Web 开发',
      tagline: '用 HTML、CSS、JavaScript 为浏览器造物，再逐步进阶框架。',
      points: ['结构、样式与交互', 'freeCodeCamp 系统课程', 'MDN 是你会反复查阅的手册'],
    },
    cs: {
      name: '计算机科学',
      tagline: '代码背后的根基：算法、数据结构，以及计算机如何思考。',
      points: ['哈佛 CS50 入门课程', '算法与数据结构', '理解 Web 与系统运作原理'],
    },
    robotics: {
      name: '机器人与 STEM',
      tagline: '用开发板、传感器和动手项目，把代码连接到真实世界。',
      points: ['Arduino 与树莓派', '传感器、电机与电路', '以项目驱动的 STEM 学习'],
    },
    ai: {
      name: 'AI 编程',
      tagline: '从机器学习概念，到用现代模型与工具动手构建。',
      points: ['Google 机器学习速成课', 'Hugging Face 实战教程', '从 Python 走向真实模型'],
    },
  },

  pathsTitle: '精选学习路径',
  pathsNote: '不知道从哪开始？跟着下面某条路线一步步来。',
  viewResources: '查看推荐资源',
  paths: {
    beginner: {
      name: '零基础入门',
      subtitle: '从没写过代码',
      steps: [
        '先用积木式工具（Scratch 或 Code.org）理解逻辑，不必纠结语法。',
        '用一门入门课学 Python，每天练一点点。',
        '做三个小项目——问答程序、计算器、待办清单。',
      ],
    },
    webdev: {
      name: '成为 Web 开发者',
      subtitle: '为浏览器造物',
      steps: [
        '用 freeCodeCamp 的响应式设计课程学 HTML 和 CSS。',
        '加入 JavaScript 与交互，边做边用 MDN 查资料。',
        '上线一个作品集网站和一个小应用，再进阶框架。',
      ],
    },
    aifirst: {
      name: 'AI 第一步',
      subtitle: 'Python → 模型',
      steps: [
        '打好 Python 基础，补充一点数学知识。',
        '学完 Google 机器学习速成课程。',
        '跟做 Hugging Face 教程，使用或微调一个真实模型。',
      ],
    },
  },

  sitesTitle: '推荐编程学习网站',
  sitesNote: '以下均为免费或可免费开始的可靠资源，链接将在提供方网站打开——ToolWild 不托管也不追踪这些网站。',

  /* 筛选与字段标签 */
  filterCategory: '类别',
  filterAudience: '年龄',
  filterDifficulty: '难度',
  filterAll: '全部',
  resultCount: '{n} 个资源',
  emptyTitle: '没有符合条件的资源',
  emptyHint: '试试清除筛选，或换一个组合。',
  reset: '重置筛选',
  fieldTarget: '适合',
  fieldDifficulty: '难度',
  fieldLanguages: '语言',
  fieldPrice: '费用',
  fieldRegistration: '注册',
  fieldVerified: '核实',
  featuredBadge: '精选',
  unverified: '待核实',
  visitSite: '访问官方网站',

  /* 枚举本地化 */
  audiences: { kids: '少儿', teens: '青少年', adults: '成人' },
  difficulties: { beginner: '入门', intermediate: '进阶', advanced: '高级' },
  prices: { free: '免费', freemium: '免费+付费', paid: '付费', unverified: '待核实' },
  registration: { no: '无需注册', optional: '可选', required: '需要', unverified: '待核实' },
  langs: { en: '英语', multi: '多语言' },
  categoryNames: {
    kids: '少儿编程', python: 'Python', web: 'Web 开发',
    cs: '计算机科学', robotics: '机器人与 STEM', ai: 'AI 编程',
  },

  /* 每个资源的文本（name / description / recommendedFor） */
  resources: {
    scratch: {
      name: 'Scratch',
      desc: '麻省理工学院出品的积木式可视化编程平台，可创作故事、游戏和动画。',
      recommendedFor: '第一次接触编程的孩子和初学者，想马上做出有趣的作品。',
    },
    codeorg: {
      name: 'Code.org',
      desc: '免费的 K–12 计算机科学课程，包含「编程一小时」和系统化课程。',
      recommendedFor: '希望有引导式、可直接用于课堂的入门课程的学生和老师。',
    },
    'blockly-games': {
      name: 'Blockly Games',
      desc: '由 Google 开发的一组积木式编程解谜与游戏。',
      recommendedFor: '适合在游戏中学习的孩子和初学者，通过短小的挑战上手。',
    },
    'khan-academy': {
      name: '可汗学院 — 计算机',
      desc: '免费提供编程、算法与计算机原理的课程和视频。',
      recommendedFor: '希望边看讲解边练习、按自己节奏学习的自学者。',
    },
    'python-tutorial': {
      name: 'Python — 官方教程',
      desc: 'Python 官方文档提供的语言教程。',
      recommendedFor: '已有一些编程基础、希望查阅权威资料的读者。',
    },
    freecodecamp: {
      name: 'freeCodeCamp',
      desc: '免费、以项目驱动的课程，覆盖 Web 开发与编程基础。',
      recommendedFor: '想通过动手做真实项目并获取免费认证的初学者。',
    },
    'odin-project': {
      name: 'The Odin Project',
      desc: '免费开源的全栈 Web 开发课程，配有大量动手项目。',
      recommendedFor: '愿意投入较长周期、以项目驱动方式学习 Web 开发的认真学习者。',
    },
    w3schools: {
      name: 'W3Schools',
      desc: '面向 HTML、CSS、JavaScript 等的参考式教程与示例。',
      recommendedFor: '需要快速查阅、希望有简单可运行示例的初学者。',
    },
    cs50: {
      name: 'CS50 — 哈佛',
      desc: '哈佛免费的计算机科学入门课，涵盖算法、数据结构等内容。',
      recommendedFor: '希望打牢大学级别基础的认真初学者。',
    },
    'mit-ocw': {
      name: 'MIT OpenCourseWare',
      desc: '麻省理工学院计算机课程免费公开的讲义、视频与作业。',
      recommendedFor: '希望独立研读深入、课程级材料的高级学习者。',
    },
    'google-ml': {
      name: 'Google — 机器学习速成课',
      desc: '快速、免费的机器学习概念入门，配有动手练习。',
      recommendedFor: '有一些 Python 基础、想入门机器学习的开发者。',
    },
    makecode: {
      name: 'Microsoft MakeCode',
      desc: '面向微控制器与物理计算的免费积木+代码编程平台。',
      recommendedFor: '探索机器人、电子与 STEM 项目的孩子和初学者。',
    },
  },

  ctaTitle: '准备好了吗？',
  ctaDesc: '选一个上面的方向，打开一个资源，今天就写下你的第一行代码。',
  disclaimer: '本页列出的第三方学习资源仅供参考。ToolWild 与这些网站无关联，其内容与可用性不受我们控制。你的学习数据不会上传到 ToolWild。',
};

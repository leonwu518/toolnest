/**
 * Coding & Computer Science 栏目英文文案（英文优先）
 * 结构：nav（导航名） + codingIndex（栏目首页全部文案）
 * 各板块正文通过 id 与 src/data/coding.js 的结构数据关联。
 */

export const nav = {
  coding: 'Coding & CS',
};

export const codingIndex = {
  name: 'Coding & Computer Science',
  h1: 'Learn Coding & Computer Science',
  title: 'Learn Coding & Computer Science — Free Paths & Resources | ToolWild',
  desc: 'A curated starting point for learning to code: kids programming, Python, web development, computer science, robotics and AI — with free learning paths and recommended sites.',
  lead: 'Coding is a skill you build by doing. This hub collects the most useful free resources and clear learning paths, from a child\'s first Scratch project to your first neural network — so you can pick a direction and start today.',

  crumbHome: 'Home',
  startTitle: 'Choose your direction',
  startNote: 'Six paths, one place. Each card links to a curated list of free resources below.',

  tracks: {
    kids: {
      name: 'Kids Coding',
      tagline: 'Playful first steps into logic and problem-solving for young learners.',
      points: ['Block-based coding with Scratch', 'Visual puzzles and game design', 'No reading or typing required to start'],
    },
    python: {
      name: 'Python Learning',
      tagline: 'A readable, versatile first language for automation, data and everything else.',
      points: ['Gentle syntax for beginners', 'Automate everyday tasks', 'Foundation for data and AI'],
    },
    web: {
      name: 'Web Development',
      tagline: 'Build for the browser with HTML, CSS and JavaScript, then grow into frameworks.',
      points: ['Structure, style and interactivity', 'FreeCodeCamp curriculum', 'MDN as the reference you keep coming back to'],
    },
    cs: {
      name: 'Computer Science',
      tagline: 'The fundamentals behind the code: algorithms, data structures and how computers think.',
      points: ['Harvard CS50 introduction', 'Algorithms and data structures', 'How the web and systems work'],
    },
    robotics: {
      name: 'Robotics & STEM',
      tagline: 'Connect code to the physical world with boards, sensors and hands-on projects.',
      points: ['Arduino and Raspberry Pi', 'Sensors, motors and circuits', 'Project-based STEM learning'],
    },
    ai: {
      name: 'AI Programming',
      tagline: 'From machine-learning concepts to building with modern models and tools.',
      points: ['Google ML crash course', 'Hugging Face hands-on tutorials', 'From Python to real models'],
    },
  },

  pathsTitle: 'Featured Learning Paths',
  pathsNote: 'Not sure where to begin? Follow one of these step-by-step routes.',
  viewResources: 'See recommended resources',
  paths: {
    beginner: {
      name: 'Absolute Beginner',
      subtitle: 'Never coded before',
      steps: [
        'Try a block-based intro (Scratch or Code.org) to learn the logic without syntax.',
        'Start Python with a beginner course and practise a little every day.',
        'Build three tiny projects — a quiz, a calculator, a to-do list.',
      ],
    },
    webdev: {
      name: 'Web Developer',
      subtitle: 'Build for the browser',
      steps: [
        'Learn HTML and CSS structure with freeCodeCamp\'s responsive design course.',
        'Add JavaScript and interactivity; use MDN to look things up as you go.',
        'Ship a portfolio site and a small app, then explore a framework.',
      ],
    },
    aifirst: {
      name: 'First Steps in AI',
      subtitle: 'Python → models',
      steps: [
        'Get comfortable with Python basics and a bit of maths.',
        'Work through Google\'s Machine Learning crash course.',
        'Follow a Hugging Face tutorial and fine-tune or use a real model.',
      ],
    },
  },

  sitesTitle: 'Recommended Coding Websites',
  sitesNote: 'All links are free or free-to-start, reputable resources. They open on the provider\'s site — ToolWild does not host or track them.',

  /* 筛选与字段标签 */
  filterCategory: 'Category',
  filterAudience: 'Age group',
  filterDifficulty: 'Level',
  filterAll: 'All',
  resultCount: '{n} resources',
  emptyTitle: 'No resources match',
  emptyHint: 'Try clearing a filter or choosing a different combination.',
  reset: 'Reset filters',
  fieldTarget: 'For',
  fieldDifficulty: 'Level',
  fieldLanguages: 'Languages',
  fieldPrice: 'Price',
  fieldRegistration: 'Sign-up',
  fieldVerified: 'Verified',
  featuredBadge: 'Featured',
  unverified: 'To verify',
  visitSite: 'Visit official site',

  /* 枚举本地化 */
  audiences: { kids: 'Kids', teens: 'Teens', adults: 'Adults' },
  difficulties: { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' },
  prices: { free: 'Free', freemium: 'Free + paid', paid: 'Paid', unverified: 'To verify' },
  registration: { no: 'Not required', optional: 'Optional', required: 'Required', unverified: 'To verify' },
  langs: { en: 'English', multi: 'Multiple languages' },
  categoryNames: {
    kids: 'Kids Coding', python: 'Python', web: 'Web Development',
    cs: 'Computer Science', robotics: 'Robotics & STEM', ai: 'AI Programming',
  },

  /* 每个资源的文本（name / description / recommendedFor） */
  resources: {
    scratch: {
      name: 'Scratch',
      desc: 'A block-based visual programming platform from MIT for creating stories, games and animations.',
      recommendedFor: 'First-time coders and young learners who want to make something fun right away.',
    },
    codeorg: {
      name: 'Code.org',
      desc: 'Free K–12 computer science curriculum with the Hour of Code and structured courses.',
      recommendedFor: 'Students and teachers looking for a guided, classroom-ready introduction.',
    },
    'blockly-games': {
      name: 'Blockly Games',
      desc: 'A set of block-based programming puzzles and games, developed by Google.',
      recommendedFor: 'Kids and beginners who learn best through play and short challenges.',
    },
    'khan-academy': {
      name: 'Khan Academy — Computing',
      desc: 'Free courses and videos on programming, algorithms and how computers work.',
      recommendedFor: 'Self-paced learners who want clear explanations alongside practice.',
    },
    'python-tutorial': {
      name: 'Python — Official Tutorial',
      desc: 'The official Python language tutorial from the Python documentation.',
      recommendedFor: 'Learners who already know some programming and want the authoritative reference.',
    },
    freecodecamp: {
      name: 'freeCodeCamp',
      desc: 'A free, project-based curriculum covering web development and programming fundamentals.',
      recommendedFor: 'Beginners who want to build real projects and earn free certifications.',
    },
    'odin-project': {
      name: 'The Odin Project',
      desc: 'A free, open-source full-stack web development curriculum with hands-on projects.',
      recommendedFor: 'Committed learners ready for a longer, project-driven path to web development.',
    },
    w3schools: {
      name: 'W3Schools',
      desc: 'Reference-style tutorials and examples for HTML, CSS, JavaScript and more.',
      recommendedFor: 'Quick look-ups and beginners who want simple, runnable examples.',
    },
    cs50: {
      name: 'CS50 — Harvard',
      desc: 'Harvard\'s free introduction to computer science, covering algorithms, data structures and more.',
      recommendedFor: 'Serious beginners who want a rigorous, university-level foundation.',
    },
    'mit-ocw': {
      name: 'MIT OpenCourseWare',
      desc: 'Free lecture notes, videos and assignments from MIT\'s computer science courses.',
      recommendedFor: 'Advanced learners who want deep, course-level material to study independently.',
    },
    'google-ml': {
      name: 'Google — Machine Learning Crash Course',
      desc: 'A fast, free introduction to machine learning concepts with hands-on exercises.',
      recommendedFor: 'Developers with some Python who want to get started with machine learning.',
    },
    makecode: {
      name: 'Microsoft MakeCode',
      desc: 'A free block-and-text coding platform for microcontrollers and physical computing.',
      recommendedFor: 'Kids and beginners exploring robotics, electronics and STEM projects.',
    },
  },

  ctaTitle: 'Ready to start?',
  ctaDesc: 'Pick a direction above, open one resource, and write your first line of code today.',
  disclaimer: 'This page lists third-party learning resources for reference only. ToolWild is not affiliated with these sites; their content and availability are outside our control. No personal learning data is uploaded to ToolWild.',
};

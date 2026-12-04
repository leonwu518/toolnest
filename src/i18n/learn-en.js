/* Learn 板块英文文案
 *
 * 四个页面（/learn/、/learn/education/、/learn/knowledge/、/learn/family/）的
 * 全部文字。结构数据在 src/data/learn.js，这里只放文字，模板不硬编码。
 */

export const learnPages = {
  /* ============ /learn/ ============ */
  learnIndex: {
    name: 'Learn',
    h1: 'Learning that stays with you',
    title: 'Learn: Education, Knowledge & Family | ToolWild',
    desc: 'A learning section for families: subject resources from Chinese to coding, original knowledge explainers, and practical notes on learning at home.',
    lead: 'ToolWild Learn has three parts. Education collects subject resources for children, students and adult learners. Knowledge Hub publishes original explainers instead of link lists. Family & Parenting is about what actually works at the kitchen table. Everything here is free to read, and nothing is published just to fill a category.',
    crumbHome: 'Home',

    centersTitle: 'Three places to start',
    centersNote: 'Each one has its own direction. Pick the one that matches what you need today.',

    centers: {
      education: {
        name: 'Education',
        tagline: 'Subjects, courses and teaching resources for learners of any age',
        points: [
          'Nine directions: Chinese, English, maths, science, coding, robotics, arts, online courses and teaching resources',
          'Coding & Computer Science is live, with 12 checked free resources and three filters',
          'Other subjects open one at a time, when there is enough real content to be useful',
        ],
        cta: 'Open Education',
      },
      knowledge: {
        name: 'Knowledge Hub',
        tagline: 'Original explainers on science, history, nature, money, life skills and books',
        points: [
          'Written to be read once and remembered, not to hit a word count',
          'Every article states where its facts come from',
          'No reposted articles and no rewritten summaries of other people\'s work',
        ],
        cta: 'Open Knowledge Hub',
      },
      family: {
        name: 'Family & Parenting',
        tagline: 'Homework, reading habits, child development and things to do together',
        points: [
          'Routines that survive a tired weekday evening, not ideal ones for a photo',
          'Reading habits for children who would rather do anything else',
          'Activities that need paper and an hour, not a subscription',
        ],
        cta: 'Open Family & Parenting',
      },
    },

    principlesTitle: 'How this section is built',
    principles: [
      {
        title: 'A card only links somewhere real',
        body: 'Directions that have no page yet are shown as Coming soon and cannot be clicked. We would rather show you an honest empty shelf than a page with three sentences and an affiliate link.',
      },
      {
        title: 'Coding sits under Education',
        body: 'Scratch, Python, C, HTML, CSS and JavaScript are taught as subjects, so they live in Education. Software you install to do the work — editors, Git, AI coding assistants — belongs in AI & Software instead. One topic, one home.',
      },
      {
        title: 'Filters before volume',
        body: 'The coding library already filters by direction, age and difficulty. New subjects inherit the same structure, so a page with 200 resources stays usable instead of turning into a wall of cards.',
      },
    ],

    ctaTitle: 'Start with the subject you are already curious about',
    ctaDesc: 'Coding & Computer Science is the first section with a full resource library. The rest follow the same pattern as they open.',
    ctaLabel: 'Browse coding resources',
  },

  /* ============ /learn/education/ ============ */
  educationIndex: {
    name: 'Education',
    h1: 'Education & Learning Resources',
    title: 'Education & Learning Resources | ToolWild',
    desc: 'Learning resources for children, students and adult learners: Chinese, English, maths, science, coding, robotics, arts, online courses and teaching materials.',
    lead: 'A subject library for anyone learning something new — a child starting school, a student preparing for exams, a parent helping with homework, or an adult changing direction. Each direction is built the same way: what to learn first, which free resources are worth the time, and how to tell whether it is working.',
    crumbHome: 'Home',

    subjectsTitle: 'Subjects',
    subjectsNote: 'Seven directions. Coding is open now; the rest are being written and will open one by one.',
    liveBadge: 'Open',
    soonBadge: 'Coming soon',
    openLabel: 'Open',

    subjects: {
      chinese: { name: 'Chinese', tagline: 'Reading, writing and the characters that take years to master' },
      english: { name: 'English', tagline: 'Phonics and vocabulary, then the jump from graded readers to real books' },
      math: { name: 'Mathematics', tagline: 'Number sense first, procedures second — the order matters' },
      science: { name: 'Science', tagline: 'Physics, chemistry and biology at the depth the question deserves' },
      coding: { name: 'Coding & Computer Science', tagline: '12 free resources, learning paths and three filters' },
      robotics: { name: 'Robotics & STEM', tagline: 'From block-based robots to microcontrollers and sensors' },
      arts: { name: 'Arts & Creativity', tagline: 'Drawing, music and making things, with practice that fits a week' },
      courses: { name: 'Online Courses', tagline: 'Free and paid course platforms, compared on what they actually teach' },
      teaching: { name: 'Teaching Resources', tagline: 'Worksheets, lesson plans and printable material for parents and teachers' },
    },


    codingTitle: 'Coding & Computer Science',
    codingNote: 'Seven directions are planned for this subject. The live library currently covers six of them with vetted free resources, learning paths and age and difficulty filters.',
    codingTracksTitle: 'Planned directions',

    codingTracks: {
      kids: 'Kids Coding',
      python: 'Python',
      web: 'Web Development',
      cpp: 'C & C++',
      cs: 'Computer Science',
      ai: 'AI & Machine Learning',
      robotics: 'Robotics & Programming',
    },

    codingCta: 'Open the coding library',

    supportTitle: 'Courses and teaching resources',
    supportNote: 'Two directions that support the subjects above rather than replacing them.',

    filterTitle: 'Built for filtering, not scrolling',
    filterNote: 'Every subject page uses one card format: what the resource is, who it suits, what language it is in, and whether it costs money. Age range and difficulty are stored as data from day one, so filters can be added without rebuilding the page. The coding library already does this with three filters.',

    soonTitle: 'About the Coming soon cards',
    soonNote: 'A direction stays closed until it has enough checked resources to be worth a visit. We do not create empty category pages for search engines — an empty page helps nobody, and it makes the good pages harder to trust.',
  },

  /* ============ /learn/knowledge/ ============ */
  knowledgeIndex: {
    name: 'Knowledge Hub',
    h1: 'Knowledge Hub',
    title: 'Knowledge Hub: Science, History & Life | ToolWild',
    desc: 'Original explainers on science, history, nature, life skills, money and books — written to be read once and remembered, with sources stated.',
    lead: 'A place for writing rather than linking. Knowledge Hub will publish original explainers: how something works, why a belief is wrong, what a piece of history actually changed. The rule is simple — if we cannot say where a fact comes from, it does not go in.',
    crumbHome: 'Home',

    categoriesTitle: 'Planned categories',
    categoriesNote: 'Six directions. Articles are being written now; none of these categories has a page yet.',
    soonBadge: 'Coming soon',

    categories: {
      science: {
        name: 'Science & Technology',
        tagline: 'How everyday things work, from batteries to bandwidth',
      },
      history: {
        name: 'History & Culture',
        tagline: 'Events, objects and ideas that still shape how we live',
      },
      nature: {
        name: 'Nature & Geography',
        tagline: 'Landscapes, climate and the living world, explained without mysticism',
      },
      life: {
        name: 'Life Skills',
        tagline: 'Practical knowledge that school rarely covers',
      },
      finance: {
        name: 'Finance & Economics',
        tagline: 'Money mechanics: interest, inflation, insurance and household budgets',
      },
      reading: {
        name: 'Books & Reading',
        tagline: 'Notes on books worth finishing, and why they were worth it',
      },
    },

    approachTitle: 'What makes an article worth publishing',
    approach: [
      'It answers one question completely instead of touching five',
      'Numbers and dates are traceable to a source, and the source is named',
      'Where experts disagree, the disagreement is described rather than settled by us',
      'It is written for a reader, not for a keyword',
    ],

    relationTitle: 'Not the same as a course directory',
    relationNote: 'Education answers "where do I learn this". Knowledge Hub answers "what is this and why does it matter". Keeping them apart means a reader looking for an explanation never lands on a list of links, and a reader looking for a course never has to read an essay first.',

    updateTitle: 'Status',
    updateNote: 'No category has enough finished articles to open yet. When one does, it gets a real page with its own index — not a placeholder.',
  },

  /* ============ /learn/family/ ============ */
  familyIndex: {
    name: 'Family & Parenting',
    h1: 'Family & Parenting',
    title: 'Family & Parenting: Learning at Home | ToolWild',
    desc: 'Practical notes on parenting, learning together, homework routines, reading habits, child development and family activities — from one household to another.',
    lead: 'Notes on the part of education that happens at home: how to sit next to a child doing homework without doing it for them, how to build a reading habit that survives a busy week, and what is reasonable to expect at each age. Written as experience, not as a manual.',
    crumbHome: 'Home',

    categoriesTitle: 'Planned categories',
    categoriesNote: 'Six directions. Pages open when there is enough written material to be useful.',
    soonBadge: 'Coming soon',

    categories: {
      parenting: {
        name: 'Parenting Tips',
        tagline: 'What worked, what backfired, and what to ignore',
      },
      parentChild: {
        name: 'Parent-Child Learning',
        tagline: 'Learning something together instead of teaching at each other',
      },
      homework: {
        name: 'Homework & Study',
        tagline: 'Routines, environment and when to step back',
      },
      readingHabit: {
        name: 'Reading Habits',
        tagline: 'Getting from "read this" to reading unprompted',
      },
      development: {
        name: 'Child Development',
        tagline: 'What is normal at each age, and when it is worth asking a professional',
      },
      activities: {
        name: 'Family Activities',
        tagline: 'Things to do that need paper, a kitchen or an afternoon',
      },
    },

    futureTitle: 'Planned later',
    futureNote: 'These are records rather than articles, so they will be built as a small private tool rather than a public page — family notes should not be indexed by search engines.',
    future: {
      parentJournal: 'Parent journal — a dated log of what you tried and what happened',
      learningNotes: 'Learning notes — a child\'s progress in one subject over time',
      readingNotes: 'Reading notes — what the family read and what each person thought',
      familyProjects: 'Family projects — longer builds, trips and experiments',
      resources: 'Resources we use — the short list that survived a year',
    },

    stanceTitle: 'A note on tone',
    stanceNote: 'Nothing here tells you that you are doing it wrong. Every family has different hours, different children and different limits. The useful part of someone else\'s experience is the detail, not the verdict.',

    updateTitle: 'Status',
    updateNote: 'All six categories are planned. None is open yet, and none has a page until there are real notes to read.',
  },
};

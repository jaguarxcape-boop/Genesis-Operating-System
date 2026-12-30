export const LEARN_PATHS = Object.freeze({
  HOME: '/',
  HOMEPAGE: '/homepage',
  ASSESSMENT: '/assessment',
  LEARNING: '/learning',
  CREATE: '/create',
  TEAM: '/team',
  GUIDE: '/guide',
  MATERIALS: '/materials',
  PRIVACY: '/privacy',
  BLOG: '/blog',
  BLOG_CATEGORY: '/blog/category/:slug',
  BLOG_POST: '/blog/:slug',
  AI_COACH: '/ai-coach',
  PRACTICE: '/practice',
  PRACTICE_MOCKUP: '/practice-mockup',
  MATH_DIAGRAM_LAB: '/math-diagram-lab',
  SCIENCE_DIAGRAM_LAB: '/science-diagram-lab',
  NOTES_CHAT_PREVIEW: '/notes-chat-preview',
  PROFILE: '/profile',
  SETTINGS: '/settings',
  SHARE: '/share/:token',
  LEGACY_PLAN: '/plan',
});

export const LEARN_ROUTES = Object.freeze([
  {
    id: 'homepage',
    path: LEARN_PATHS.HOMEPAGE,
    label: 'AI Coach overview',
    title: 'GenesisOs AI Coach | Ghana NaCCA lesson plans and learner notes',
    description: 'Create Ghana NaCCA-aligned lesson plans and learner notes for Basic Schools, then review and edit each draft before using it.',
    robots: 'noindex,nofollow',
  },
  {
    id: 'home',
    path: LEARN_PATHS.HOME,
    label: 'Home',
    mobileLabel: 'Home',
    heading: 'Choose your learning or teaching path',
    title: 'Learn or Teach | GenesisOs AI Coach',
    description: 'Practice curriculum-aligned questions as a learner or create classroom materials as a teacher.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'create',
    path: LEARN_PATHS.CREATE,
    label: 'Create materials',
    mobileLabel: 'Create',
    title: 'Create Learning Materials | GenesisOs AI Coach',
    description: 'Prepare Ghana NaCCA-aligned lesson plans and learner notes with GenesisOs AI Coach.',
    robots: 'noindex,follow',
  },
  {
    id: 'assessment',
    path: LEARN_PATHS.ASSESSMENT,
    label: 'Assessment tools',
    mobileLabel: 'Assessment',
    heading: 'Assessment Tools',
    title: 'Assessment Tools | GenesisOs AI Coach',
    description: 'Create questions and assessment materials to evaluate learner understanding.',
    robots: 'noindex,follow',
  },
  {
    id: 'learning',
    path: LEARN_PATHS.LEARNING,
    label: 'Learning tools',
    mobileLabel: 'Learning',
    heading: 'Learning Tools',
    title: 'Learning Tools | GenesisOs AI Coach',
    description: 'Prepare teaching and learning materials for your classroom.',
    robots: 'noindex,follow',
  },
  {
    id: 'guide',
    path: LEARN_PATHS.GUIDE,
    label: 'How it works',
    mobileLabel: 'Guide',
    title: 'How It Works | GenesisOs AI Coach',
    description: 'See how GenesisOs AI Coach helps Ghanaian teachers move from curriculum selection to classroom-ready learning materials.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'materials',
    path: LEARN_PATHS.MATERIALS,
    label: 'Saved materials',
    mobileLabel: 'Library',
    title: 'Saved Learning Materials | GenesisOs AI Coach',
    description: 'Review and manage lesson plans and learner notes created with GenesisOs AI Coach.',
    robots: 'noindex,follow',
  },
  {
    id: 'team',
    path: LEARN_PATHS.TEAM,
    title: 'Meet the Team | GenesisOs AI Coach',
    description: 'Meet the people building GenesisOs AI Coach, a curriculum-grounded teaching and learning assistant for Ghanaian schools.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'privacy',
    path: LEARN_PATHS.PRIVACY,
    title: 'Privacy Policy | GenesisOs',
    description: 'Read the GenesisOs Privacy Policy. Learn how we collect, use, and protect data for Ghanaian educational institutions.',
    robots: 'noindex,follow',
  },
  {
    id: 'blog',
    path: LEARN_PATHS.BLOG,
    label: 'Blog',
    mobileLabel: 'Blog',
    title: 'GenesisOs AI Coach Blog | NaCCA Curriculum & Teaching Resources',
    description: 'Read the GenesisOs AI Coach blog for NaCCA curriculum guides, lesson planning tips, and teaching resources for Ghanaian Basic Schools.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'practice',
    path: LEARN_PATHS.PRACTICE,
    title: 'Practice Questions | GenesisOs',
    heading: 'Practice',
    description: 'Practice questions on a curriculum or student-chosen topic.',
    robots: 'noindex,nofollow',
  },
  {
    id: 'practice-mockup',
    path: LEARN_PATHS.PRACTICE_MOCKUP,
    title: 'Practice Interactive Mockup | GenesisOs',
    heading: 'Practice Mockup',
    description: 'Interactive Kofi Star, Story-Beat, and AI Voice Tutor prototype.',
    robots: 'noindex,nofollow',
  },
  {
    id: 'math-diagram-lab',
    path: LEARN_PATHS.MATH_DIAGRAM_LAB,
    title: 'Math Diagram Lab | GenesisOs',
    heading: 'Math Diagram Lab',
    description: 'Diagnostic workbench for mathematics diagram question generation.',
    robots: 'noindex,nofollow',
  },
  {
    id: 'science-diagram-lab',
    path: LEARN_PATHS.SCIENCE_DIAGRAM_LAB,
    title: 'Science Diagram Lab | GenesisOs',
    heading: 'Science Diagram Lab',
    description: 'Diagnostic workbench for Basic 1-9 science visual and diagram question generation.',
    robots: 'noindex,nofollow',
  },
  {
    id: 'notes-chat-preview',
    path: LEARN_PATHS.NOTES_CHAT_PREVIEW,
    title: 'ChatGPT Notes Reader Preview | GenesisOs',
    heading: 'Notes Chat Preview',
    description: 'Preview of the standalone ChatGPT-style post-generation learner notes reader.',
    robots: 'noindex,nofollow',
  },
  {
    id: 'ai-coach',
    path: LEARN_PATHS.AI_COACH,
    label: 'Question generator',
    mobileLabel: 'Questions',
    title: 'Question Generator | GenesisOs AI Coach',
    heading: 'Question Generator',
    description: 'Create curriculum-aligned questions and written-response assessments for your class.',
    robots: 'noindex,follow',
  },
  {
    id: 'profile',
    path: LEARN_PATHS.PROFILE,
    label: 'Profile & Settings',
    mobileLabel: 'Profile',
    heading: 'Profile & Settings',
    title: 'Profile & Settings | GenesisOs AI Coach',
    description: 'Manage your academic defaults, app preferences, household profiles, and 7-day session security.',
    robots: 'noindex,nofollow',
  },
]);

export function getLearnPageMetadata(pathname) {
  const normalizedPath = pathname.replace(/\/+$/, '') || LEARN_PATHS.HOME;
  const route = LEARN_ROUTES.find((candidate) => candidate.path === normalizedPath);

  if (route) {
    // Blog URLs are canonicalised with a trailing slash to match the server-rendered pages.
    const canonicalPath = route.id === 'blog' ? `${route.path}/` : route.path;
    return { ...route, canonicalPath };
  }

  if (normalizedPath === LEARN_PATHS.LEGACY_PLAN) {
    const createRoute = LEARN_ROUTES.find((candidate) => candidate.id === 'create');
    return { ...createRoute, canonicalPath: LEARN_PATHS.CREATE };
  }

  if (normalizedPath === LEARN_PATHS.SETTINGS) {
    const profileRoute = LEARN_ROUTES.find((candidate) => candidate.id === 'profile');
    return { ...profileRoute, canonicalPath: LEARN_PATHS.PROFILE };
  }

  // Handle blog category routes: /blog/category/:slug
  const blogCategoryMatch = normalizedPath.match(/^\/blog\/category\/([^/]+)$/);
  if (blogCategoryMatch) {
    const categoryLabel = decodeURIComponent(blogCategoryMatch[1])
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: `${categoryLabel} | GenesisOs AI Coach Blog`,
      description: `Browse ${categoryLabel} blog posts from GenesisOs AI Coach.`,
      robots: 'index,follow,max-image-preview:large',
      canonicalPath: `${normalizedPath}/`,
    };
  }

  // Handle blog detail routes: /blog/:slug
  const blogMatch = normalizedPath.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    return {
      title: 'Blog Post | GenesisOs AI Coach',
      description: 'Read NaCCA curriculum and teaching articles from GenesisOs AI Coach.',
      robots: 'index,follow,max-image-preview:large',
      canonicalPath: `${normalizedPath}/`,
    };
  }

  return {
    title: 'GenesisOs AI Coach | Ghana NaCCA lesson plans and learner notes',
    description: 'Create Ghana NaCCA curriculum-grounded lesson plans and learner notes with GenesisOs AI Coach.',
    robots: 'noindex,follow',
    canonicalPath: LEARN_PATHS.HOME,
  };
}

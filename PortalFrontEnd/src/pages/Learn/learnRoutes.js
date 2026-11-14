export const LEARN_PATHS = Object.freeze({
  HOME: '/',
  CREATE: '/create',
  TEAM: '/team',
  GUIDE: '/guide',
  MATERIALS: '/materials',
  PRIVACY: '/privacy',
  BLOG: '/blog',
  BLOG_POST: '/blog/:slug',
  AI_COACH: '/ai-coach',
  LEGACY_PLAN: '/plan',
});

export const LEARN_ROUTES = Object.freeze([
  {
    id: 'home',
    path: LEARN_PATHS.HOME,
    label: 'Home',
    mobileLabel: 'Home',
    primaryNavigation: true,
    title: 'Ghana NaCCA Lesson Plans & Learner Notes | GenesisOs AI Coach',
    description: 'Create Ghana NaCCA-aligned lesson plans and learner notes for Basic Schools. Choose a material, select your curriculum, then review and edit your draft.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'create',
    path: LEARN_PATHS.CREATE,
    label: 'Create materials',
    mobileLabel: 'Create',
    primaryNavigation: true,
    title: 'Create Learning Materials | GenesisOs AI Coach',
    description: 'Prepare Ghana NaCCA-aligned lesson plans and learner notes with GenesisOs AI Coach.',
    robots: 'noindex,follow',
  },
  {
    id: 'guide',
    path: LEARN_PATHS.GUIDE,
    label: 'How it works',
    mobileLabel: 'Guide',
    primaryNavigation: true,
    title: 'How It Works | GenesisOs AI Coach',
    description: 'See how GenesisOs AI Coach helps Ghanaian teachers move from curriculum selection to classroom-ready learning materials.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'materials',
    path: LEARN_PATHS.MATERIALS,
    label: 'Saved materials',
    mobileLabel: 'Library',
    primaryNavigation: true,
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
    primaryNavigation: true,
    title: 'GenesisOs AI Coach Blog | NaCCA Curriculum & Teaching Resources',
    description: 'Read the GenesisOs AI Coach blog for NaCCA curriculum guides, lesson planning tips, and teaching resources for Ghanaian Basic Schools.',
    robots: 'index,follow,max-image-preview:large',
  },
  {
    id: 'ai-coach',
    path: LEARN_PATHS.AI_COACH,
    label: 'Objective questions',
    mobileLabel: 'Questions',
    primaryNavigation: true,
    title: 'WAEC Question Generator | GenesisOs AI Coach',
    description: 'Generate WAEC-standard objective questions that test critical thinking. AI-powered question generation aligned with curriculum indicators.',
    robots: 'noindex,follow',
  },
]);

export const LEARN_PRIMARY_NAV = LEARN_ROUTES.filter((route) => route.primaryNavigation);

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

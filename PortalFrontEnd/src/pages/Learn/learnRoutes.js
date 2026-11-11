export const LEARN_PATHS = Object.freeze({
  HOME: '/',
  CREATE: '/create',
  TEAM: '/team',
  GUIDE: '/guide',
  MATERIALS: '/materials',
  PRIVACY: '/privacy',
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
]);

export const LEARN_PRIMARY_NAV = LEARN_ROUTES.filter((route) => route.primaryNavigation);

export function getLearnPageMetadata(pathname) {
  const normalizedPath = pathname.replace(/\/+$/, '') || LEARN_PATHS.HOME;
  const route = LEARN_ROUTES.find((candidate) => candidate.path === normalizedPath);

  if (route) {
    return { ...route, canonicalPath: route.path };
  }

  if (normalizedPath === LEARN_PATHS.LEGACY_PLAN) {
    const createRoute = LEARN_ROUTES.find((candidate) => candidate.id === 'create');
    return { ...createRoute, canonicalPath: LEARN_PATHS.CREATE };
  }

  return {
    title: 'GenesisOs AI Coach | Ghana NaCCA lesson plans and learner notes',
    description: 'Create Ghana NaCCA curriculum-grounded lesson plans and learner notes with GenesisOs AI Coach.',
    robots: 'noindex,follow',
    canonicalPath: LEARN_PATHS.HOME,
  };
}

/**
 * Subscription catalog loader for the marketing landing page.
 *
 * Source of truth: docs/subscription/subscription_details.json — the exact same
 * file that seeds `SubscriptionPlan` / `SubscriptionFeature` on the backend via
 * `manage.py seed_subscription_catalog`. The `copy-subscription-catalog` Vite
 * plugin copies it into PortalFrontEnd/public/data/ on every dev start / build,
 * so it is served from `${import.meta.env.BASE_URL}data/subscription_details.json`
 * (mirrors how public/legal/*.md is handled).
 *
 * The catalog only carries plan identity (name, price) and feature
 * entitlements. Narrative marketing copy — what a tier saves, who it
 * conveniences, the one-line promise, accent colour — has no catalog
 * equivalent, so it lives in PLAN_PRESENTATION below, keyed by plan `key`.
 */

const CATALOG_PATH = `${import.meta.env.BASE_URL || '/'}data/subscription_details.json`.replace(/\/+/g, '/');

const CURRENCY_SYMBOLS = { GHS: 'GH₵' };

/** Sample enrolment used for the "e.g. GH₵ X / term for N students" hint. */
const EXAMPLE_STUDENT_COUNT = 300;

/**
 * Display labels for the catalog's `pricing.billing_cycle`. The catalog is the
 * authoritative source for the billing period — it reads "term", which matches
 * the legal drafts and the backend's `SchoolSubscription.price_per_student`
 * ("Configurable price per student per term."). Unknown or absent values fall
 * back to the per-term label rather than breaking the pricing section.
 */
const BILLING_CYCLE_LABELS = {
  term: { period: '/ student / term', unit: 'term' },
  termly: { period: '/ student / term', unit: 'term' },
  year: { period: '/ student / year', unit: 'year' },
  annual: { period: '/ student / year', unit: 'year' },
  annually: { period: '/ student / year', unit: 'year' },
  month: { period: '/ student / month', unit: 'month' },
  monthly: { period: '/ student / month', unit: 'month' },
};

const DEFAULT_BILLING_CYCLE = BILLING_CYCLE_LABELS.term;

/** Maps the catalog's `pricing.billing_cycle` to the label the cards display. */
function resolveBillingCycle(catalog) {
  const cycle = String(catalog?.pricing?.billing_cycle || '').trim().toLowerCase();
  return BILLING_CYCLE_LABELS[cycle] || DEFAULT_BILLING_CYCLE;
}

/**
 * Capabilities every tier gets but which are deliberately absent from the
 * entitlement catalog (they are not gated, so they carry no feature code).
 * Attached only to the cheapest plan — every higher tier shows
 * "Everything in <previous tier>" instead.
 */
const PLATFORM_BASELINE = [
  { text: 'Student Information System', included: true },
  { text: 'Staff Management', included: true },
  { text: 'Grades & Report Cards', included: true },
  { text: 'Digital Attendance', included: true },
  { text: 'Basic Fee Management', included: true },
];

/**
 * Presentation-only metadata keyed by the catalog plan `key`.
 * `extras` are commercial / service promises that have no feature code in the
 * catalog (support tiers, account management, coming-soon items).
 */
const PLAN_PRESENTATION = {
  CORE: {
    description: "Digitise your school's essentials.",
    promise: 'You manage it digitally.',
    saves: 'Paperwork • Manual records • Repeated data entry • Time',
    convenience: [
      { role: 'Teachers', desc: 'Access and manage records digitally' },
      { role: 'Parents', desc: 'Stay informed through attendance alerts' },
      { role: 'Students', desc: 'Digitally organised school records' },
      { role: 'Administrators', desc: 'Find information instantly' },
      { role: 'School', desc: 'One connected digital system' },
    ],
    accentColor: '#334155',
    popular: false,
    buttonText: 'Start Free Trial',
    extras: [
      { text: 'Free Setup & Training', included: true },
      { text: 'Standard Support', included: true },
    ],
  },
  CONVENIENCE: {
    description: 'Automate routine work and keep your school connected.',
    promise: 'GenesisOS does more of it for you.',
    saves: 'Manual grade entry • Payment queues • Payment chasing • Repetitive communication • Administrative work',
    convenience: [
      { role: 'Teachers', desc: 'Upload grades instead of typing them one by one' },
      { role: 'Parents', desc: 'Pay fees and access information from anywhere' },
      { role: 'Students', desc: 'Access school services digitally' },
      { role: 'Administrators', desc: 'Payments and routine processes happen automatically' },
      { role: 'School', desc: 'Collect fees and communicate without constant human intervention' },
    ],
    accentColor: '#06b6d4',
    popular: true,
    buttonText: 'Start Free Trial',
    extras: [
      { text: 'Priority Support', subtext: 'Get fast-tracked help from our support team via dedicated WhatsApp and email channels', included: true },
    ],
  },
  SUPER_INTELLIGENCE: {
    description: 'Know what is happening across your school.',
    promise: 'GenesisOS helps you know what to do next.',
    saves: 'Manual analysis • Report compilation • Data hunting • Financial reconciliation • Management time',
    convenience: [
      { role: 'Teachers', desc: 'Know which students need attention' },
      { role: 'Parents', desc: "Gain greater visibility into their child's progress" },
      { role: 'Students', desc: 'Get earlier academic intervention' },
      { role: 'Administrators', desc: 'See trends without manually compiling reports' },
      { role: 'School Leadership', desc: 'Know what needs attention and act earlier' },
    ],
    accentColor: '#6366f1',
    popular: false,
    buttonText: 'Book a Demo',
    extras: [
      { text: 'Custom School Domain', subtext: "Use your school's own domain for the GenesisOS portal", included: true },
      { text: 'Dedicated Account Manager', subtext: 'A named GenesisOS representative who helps your school with onboarding, adoption and ongoing support', included: true },
      { text: 'Staff Payroll Management*', subtext: 'Automate monthly staff salary calculations, deductions, and generate digital payslips', comingSoon: true, included: true },
      { text: 'Inter-School Debt Check*', subtext: 'Identify outstanding school obligations reported by participating schools when processing a new admission', comingSoon: true, included: true },
    ],
  },
};

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Throws a descriptive error when the catalog is not shaped as expected. */
export function validateCatalog(data) {
  if (!isPlainObject(data)) {
    throw new Error('Subscription catalog is not a JSON object.');
  }
  if (!Array.isArray(data.features)) {
    throw new Error('Subscription catalog is missing its "features" array.');
  }
  if (!Array.isArray(data.plans) || data.plans.length === 0) {
    throw new Error('Subscription catalog is missing its "plans" array.');
  }
  for (const plan of data.plans) {
    if (!isPlainObject(plan) || typeof plan.key !== 'string' || !Array.isArray(plan.feature_codes)) {
      throw new Error('Subscription catalog contains a malformed plan entry.');
    }
  }
  return data;
}

export async function fetchSubscriptionCatalog(signal) {
  const res = await fetch(CATALOG_PATH, { signal });
  if (!res.ok) {
    throw new Error(`Subscription catalog request failed (${res.status}).`);
  }
  return validateCatalog(await res.json());
}

function formatPrice(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return String(amount ?? '');
  return value.toLocaleString('en-GH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/**
 * Turns the raw catalog into the shape PricingSection renders.
 * Plans are ordered cheapest → most expensive so each tier can advertise
 * "Everything in <previous tier>" plus the features it actually adds.
 */
export function buildPlanCards(catalog) {
  const featureByCode = new Map(catalog.features.map((feature) => [feature.code, feature]));
  const currency = catalog.pricing?.currency;
  const symbol = CURRENCY_SYMBOLS[currency] || currency || '';

  const plans = [...catalog.plans].sort(
    (a, b) => Number(a.base_price_per_student || 0) - Number(b.base_price_per_student || 0)
  );
  const billing = resolveBillingCycle(catalog);

  return plans.map((plan, index) => {
    const meta = PLAN_PRESENTATION[plan.key] || {};
    const previous = index > 0 ? plans[index - 1] : null;
    const previousCodes = new Set(previous?.feature_codes || []);

    const features = [];
    if (index === 0) {
      features.push(...PLATFORM_BASELINE);
    } else if (previous) {
      features.push({
        text: `Everything in ${previous.name}`,
        subtext: `All features from the ${previous.name} tier are included`,
        included: true,
      });
    }

    // Catalog entitlements this plan adds on top of the tier below it.
    for (const code of plan.feature_codes) {
      const feature = featureByCode.get(code);
      if (!feature || previousCodes.has(code)) continue;
      features.push({ text: feature.name, subtext: feature.description, included: true });
    }

    // Commercial / service promises that carry no feature code.
    features.push(...(meta.extras || []));

    const price = plan.base_price_per_student;

    return {
      key: plan.key,
      name: plan.name,
      price: `${symbol} ${formatPrice(price)}`.trim(),
      period: billing.period,
      example: `e.g., ${symbol} ${formatPrice(Number(price) * EXAMPLE_STUDENT_COUNT)} / ${billing.unit} for ${EXAMPLE_STUDENT_COUNT} students`.trim(),
      description: meta.description || '',
      promise: meta.promise || '',
      features,
      saves: meta.saves,
      convenience: meta.convenience || [],
      popular: Boolean(meta.popular),
      buttonText: meta.buttonText || 'Book a Demo',
      accentColor: meta.accentColor || '#334155',
    };
  });
}

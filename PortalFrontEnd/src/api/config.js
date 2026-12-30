/**
 * API Configuration Layer
 * Centralizes environmental variables and enforces logic for dev-fallbacks vs prod-failures.
 */

/**
 * Access dynamic runtime configuration injected by Django into window.__GENESIS_CONFIG__.
 * This provides a single source of truth from backend environment variables (PARENT_HOSTS)
 * without requiring client-side recompilation.
 */
export const getRuntimeConfig = () => {
    if (typeof window !== 'undefined' && window.__GENESIS_CONFIG__) {
        return window.__GENESIS_CONFIG__;
    }
    return null;
};

export const isStudyNotesStreamingEnabled = () => {
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig !== null && 'studyNotesStreamingEnabled' in runtimeConfig) {
        return Boolean(runtimeConfig.studyNotesStreamingEnabled);
    }
    return Boolean(
        import.meta.env?.DEV
        && import.meta.env?.VITE_STUDY_NOTES_STREAMING_ENABLED !== 'false',
    );
};

export const isStudyNotesChatEnabled = () => {
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig !== null && 'studyNotesChatEnabled' in runtimeConfig) {
        return Boolean(runtimeConfig.studyNotesChatEnabled);
    }
    return false;
};

export const isLessonPlanStreamingEnabled = () => {
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig !== null && 'lessonPlanStreamingEnabled' in runtimeConfig) {
        return Boolean(runtimeConfig.lessonPlanStreamingEnabled);
    }
    return Boolean(
        import.meta.env?.DEV
        && import.meta.env?.VITE_LESSON_PLAN_STREAMING_ENABLED !== 'false',
    );
};

export const isQuestionStreamingEnabled = () => {
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig !== null && 'questionStreamingEnabled' in runtimeConfig) {
        return runtimeConfig.questionStreamingEnabled !== false;
    }
    if (import.meta.env?.VITE_QUESTION_STREAMING_ENABLED === 'false') {
        return false;
    }
    return true;
};

const KNOWN_PLATFORM_DOMAINS = [
    'genesis-operating-system.st.addinysite.com',
    'genesis-operating-system-2.st.addinysite.com',
    'genesisengine.org',
    'genesisengine.net',
];

export const isLearnHostname = (hostname = (typeof window !== 'undefined' ? window.location.hostname : '')) => {
    if (!hostname) return false;
    const normalizedHostname = hostname.toLowerCase();

    // 1. Dynamic runtime config injected by Django
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig?.learnHosts && Array.isArray(runtimeConfig.learnHosts)) {
        if (runtimeConfig.learnHosts.some((host) => String(host).toLowerCase() === normalizedHostname)) {
            return true;
        }
    }

    // 2. Generic learn/study prefixes (learn.*, study.*)
    if (normalizedHostname.startsWith('learn.') || normalizedHostname.startsWith('study.')) return true;

    // 3. Fallback known hosts
    return (
        normalizedHostname === 'learn.genesisengine.org' ||
        normalizedHostname === 'study.genesisengine.org' ||
        normalizedHostname === 'learn.localhost' ||
        normalizedHostname === 'study.localhost' ||
        normalizedHostname === 'learn.genesis-operating-system.st.addinysite.com' ||
        normalizedHostname === 'study.genesis-operating-system.st.addinysite.com' ||
        normalizedHostname === 'learn.genesis-operating-system-2.st.addinysite.com' ||
        normalizedHostname === 'study.genesis-operating-system-2.st.addinysite.com'
    );
};

export const isStagingNoIndexHostname = (hostname = (typeof window !== 'undefined' ? window.location.hostname : '')) => {
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig?.environment === 'staging') return true;
    if (!hostname) return false;
    const normalizedHostname = hostname.toLowerCase();
    return (
        normalizedHostname === 'study.genesisengine.org' ||
        normalizedHostname.startsWith('study.') ||
        normalizedHostname === 'genesis-operating-system.st.addinysite.com' ||
        normalizedHostname === 'genesis-operating-system-2.st.addinysite.com' ||
        normalizedHostname.endsWith('.st.addinysite.com') ||
        normalizedHostname.endsWith('.addinysite.com')
    );
};

export const isStagingLearnHostname = isStagingNoIndexHostname;

const getPlatformDomain = () => {
    if (typeof window === 'undefined') return 'localhost';
    const hostname = window.location.hostname;

    // 1. Dynamic runtime config injected by Django (Single Source of Truth)
    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig?.parentHosts && Array.isArray(runtimeConfig.parentHosts)) {
        for (const domain of runtimeConfig.parentHosts) {
            if (hostname === domain || hostname.endsWith(`.${domain}`)) {
                return domain;
            }
        }
    }

    // 2. Explicit environment variable (supports comma-separated list for Vite dev)
    const envDomains = import.meta.env.VITE_PLATFORM_DOMAINS || import.meta.env.VITE_PLATFORM_DOMAIN;
    if (envDomains && envDomains !== 'localhost') {
        const domains = envDomains.split(',').map(d => d.trim().replace(/^https?:\/\//, '').split(':')[0]);
        for (const domain of domains) {
            if (hostname === domain || hostname.endsWith(`.${domain}`)) {
                return domain;
            }
        }
    }

    // 3. Known Platform Domains Fallback
    for (const domain of KNOWN_PLATFORM_DOMAINS) {
        if (hostname === domain || hostname.endsWith(`.${domain}`)) {
            return domain;
        }
    }

    // 4. Auto-Discovery for Render & Custom Domains
    // Handle localhost (including subdomains like school.localhost)
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1') return 'localhost';

    const parts = hostname.split('.');

    // Handle .onrender.com
    if (hostname.endsWith('.onrender.com')) {
        if (parts.length === 3) return hostname;
        if (parts.length > 3) return parts.slice(-3).join('.');
    }

    // Handle Custom Domains (e.g. genesisengine.org or school.genesisengine.org)
    // We assume the last two parts are the platform apex (works for .org, .com, .net, etc.)
    if (parts.length >= 2) {
        // Basic check to avoid IP addresses
        if (!/^\d/.test(hostname)) {
            return parts.slice(-2).join('.');
        }
    }

    return 'localhost';
};


/**
 * Robust Platform Domain Identification
 * Stripped of ports and protocol for logical comparison.
 */
export const PLATFORM_DOMAIN = getPlatformDomain();

const getApiBaseUrl = () => {
    const protocol = window.location.protocol.replace(':', '');
    const hostname = window.location.hostname;
    const currentHost = window.location.host;

    // 1. Explicit Environment Variable (if provided and single)
    let base = import.meta.env.VITE_PLATFORM_DOMAIN;
    if (base && base.includes(',')) base = null; // List of domains, not an API host

    // 2. Intelligent Auto-Discovery
    if (!base) {
        const isLocalhostEnv = hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1';
        if (isLocalhostEnv) {
            // When already running on backend port (e.g. Django serving frontend dist at learn.localhost:8000)
            const port = window.location.port;
            if (port === '8000') {
                return `${protocol}://${currentHost}/api`;
            }
            // When frontend is on Vite/dev server (e.g. 5173), target Django on port 8000 with matching hostname/subdomain
            return `${protocol}://${hostname}:8000/api`;
        } else {
            base = currentHost; // Default for Render/Production (same-domain API)
        }
    }

    // 3. Final Construction
    // If we are already on the same host as the API, just return it
    if (base === currentHost) {
        return `${protocol}://${currentHost}/api`;
    }

    // Fallback for cases where API is on a different root domain (explicitly set)
    return `${protocol}://${base}/api`;
};

const getMediaBaseUrl = () => {
    const envUrl = import.meta.env.VITE_MEDIA_BASE_URL;
    if (envUrl) return envUrl;

    if (import.meta.env.PROD) return '';

    // Mirror the API base logic for local dev
    const protocol = window.location.protocol.replace(':', '');
    const hostname = window.location.hostname;
    const isLocalhostEnv = hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1';
    if (isLocalhostEnv) {
        const port = window.location.port;
        if (port === '8000') {
            return `${protocol}://${window.location.host}`;
        }
        return `${protocol}://${hostname}:8000`;
    }
    return '';
};


export const API_BASE_URL = getApiBaseUrl();
export const MEDIA_BASE_URL = getMediaBaseUrl();

/**
 * Returns the full URL for an institutional portal.
 */
export const getInstitutionalUrl = (subdomain, path = '') => {
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    const port = window.location.port ? `:${window.location.port}` : '';

    // 1. If we are on a production domain, always use that domain for links
    if (PLATFORM_DOMAIN !== 'localhost') {
        return `${protocol}//${subdomain}.${PLATFORM_DOMAIN}${port}${path}`;
    }

    // 2. Development Fallback (localhost)
    return `${protocol}//${subdomain}.localhost${port}${path}`;
};

/**
 * Returns the root URL of the GenesisOs platform (Landing Page).
 */
export const getPlatformRootUrl = () => {
    const protocol = window.location.protocol;
    const port = window.location.port ? `:${window.location.port}` : '';
    return `${protocol}//${PLATFORM_DOMAIN}${port}`;
};

export const ENDPOINTS = {
    LOGIN: `${API_BASE_URL}/token/`,
    REFRESH: `${API_BASE_URL}/token/refresh/`,
    LOGOUT: `${API_BASE_URL}/auth/logout/`,
    ME: `${API_BASE_URL}/auth/me/`,
    TENANT_CONFIG: `${API_BASE_URL}/accounts/tenants/config/`,
    VISION_EXTRACT: '/vision/extract-data/',
};


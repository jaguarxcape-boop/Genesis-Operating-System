/**
 * API Configuration Layer
 * Centralizes environmental variables and enforces logic for dev-fallbacks vs prod-failures.
 */

const getPlatformDomain = () => {
  const hostname = window.location.hostname;

  // 1. Explicit environment variable (supports comma-separated list)
  const envDomains = import.meta.env.VITE_PLATFORM_DOMAIN;
  if (envDomains) {
      const domains = envDomains.split(',').map(d => d.trim().replace(/^https?:\/\//, '').split(':')[0]);
      
      // If our current hostname ends with one of these domains, use that as the primary PLATFORM_DOMAIN
      for (const domain of domains) {
          if (hostname === domain || hostname.endsWith(`.${domain}`)) {
              return domain;
          }
      }
      
      // Default to the first one if no match (fallback)
      return domains[0];
  }

  // 2. Auto-Discovery for Render
  if (hostname.endsWith('.onrender.com')) {
      const parts = hostname.split('.');
      if (parts.length === 3) return hostname;
      if (parts.length > 3) return parts.slice(-3).join('.');
  }

  // 3. Local Development Fallback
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

  // 1. Respect explicit Environment Variable
  let base = import.meta.env.VITE_PLATFORM_DOMAIN;

  // 2. Intelligent Auto-Discovery
  if (!base) {
      if (hostname === 'localhost' || hostname === '127.0.0.1') {
          base = 'localhost:8000'; // Default local Django port
      } else {
          base = currentHost; // Default for Render/Production (same-domain API)
      }
  }

  // 3. Subdomain Logic
  if (hostname.endsWith(`.${PLATFORM_DOMAIN}`) && hostname !== PLATFORM_DOMAIN) {
    const subdomain = hostname.replace(`.${PLATFORM_DOMAIN}`, '');
    if (subdomain !== 'www') {
      return `${protocol}://${subdomain}.${base}/api`;
    }
  }

  // Fallback to root API
  return `${protocol}://${base}/api`;
};

const getMediaBaseUrl = () => {
    const envUrl = import.meta.env.VITE_MEDIA_BASE_URL;
    if (envUrl) return envUrl;
    
    if (import.meta.env.PROD) return ''; 

    // Mirror the API base logic for local dev
    const protocol = window.location.protocol.replace(':', '');
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return `${protocol}://localhost:8000`;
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
    const port = window.location.port ? `:${window.location.port}` : '';
    
    // In development or if using localhost
    if (PLATFORM_DOMAIN === 'localhost') {
        return `${protocol}//${subdomain}.localhost${port}${path}`;
    }
    
    // In production, use the platform domain
    return `${protocol}//${subdomain}.${PLATFORM_DOMAIN}${port}${path}`;
};

/**
 * Returns the root URL of the Genesis OS platform (Landing Page).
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
};


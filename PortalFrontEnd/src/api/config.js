/**
 * API Configuration Layer
 * Centralizes environmental variables and enforces logic for dev-fallbacks vs prod-failures.
 */

const getPlatformDomain = () => {
  // 1. Explicit environment variable takes precedence (for custom domains)
  const envDomain = import.meta.env.VITE_PLATFORM_DOMAIN;
  if (envDomain) {
      return envDomain.replace(/^https?:\/\//, '').split(':')[0];
  }

  // 2. Auto-Discovery for Render: 
  // If we are on an .onrender.com address, treat the primary hostname as the platform root.
  const hostname = window.location.hostname;
  if (hostname.endsWith('.onrender.com')) {
      // If it's a 3-part name (xxx.onrender.com), it's the platform root.
      // If it's 4-part (school.xxx.onrender.com), we'll extract the platform root.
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


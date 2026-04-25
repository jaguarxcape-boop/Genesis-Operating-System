/**
 * API Configuration Layer
 * Centralizes environmental variables and enforces logic for dev-fallbacks vs prod-failures.
 */

const getPlatformDomain = () => {
  return import.meta.env.VITE_PLATFORM_DOMAIN || 'localhost:8000';
};

const getApiBaseUrl = () => {
  const protocol = import.meta.env.VITE_API_PROTOCOL || 'http';
  const platformDomain = getPlatformDomain();

  const hostname = window.location.hostname;
  const parts = hostname.split('.');
  
  if (parts.length > 1) {
    const subdomain = parts[0];
    if (subdomain !== 'localhost' && subdomain !== 'www') {
      return `${protocol}://${subdomain}.${platformDomain}/api`;
    }
  }

  return `${protocol}://${platformDomain}/api`;
};

const getMediaBaseUrl = () => {
    const envUrl = import.meta.env.VITE_MEDIA_BASE_URL;
    if (envUrl) return envUrl;
    
    if (import.meta.env.PROD) return ''; 
    const protocol = import.meta.env.VITE_API_PROTOCOL || 'http';
    return `${protocol}://${getPlatformDomain()}`;
};

export const PLATFORM_DOMAIN = getPlatformDomain();
export const API_BASE_URL = getApiBaseUrl();
export const MEDIA_BASE_URL = getMediaBaseUrl();

export const getInstitutionalUrl = (subdomain, path = '') => {
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    const port = window.location.port ? `:${window.location.port}` : '';
    
    // In development with localhost
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return `${protocol}//${subdomain}.localhost${port}${path}`;
    }
    
    // In production, assume we are on the platform domain
    const domainParts = hostname.split('.');
    const baseDomain = domainParts.length > 2 ? domainParts.slice(-2).join('.') : hostname;
    return `${protocol}//${subdomain}.${baseDomain}${path}`;
};

export const getPlatformRootUrl = () => {
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    const port = window.location.port ? `:${window.location.port}` : '';
    
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return `${protocol}//localhost${port}`;
    }
    
    const domainParts = hostname.split('.');
    const baseDomain = domainParts.length > 2 ? domainParts.slice(-2).join('.') : hostname;
    return `${protocol}//${baseDomain}`;
};

export const ENDPOINTS = {
    LOGIN: `${API_BASE_URL}/token/`,
    REFRESH: `${API_BASE_URL}/token/refresh/`,
    LOGOUT: `${API_BASE_URL}/auth/logout/`,
    ME: `${API_BASE_URL}/auth/me/`,
    TENANT_CONFIG: `${API_BASE_URL}/accounts/tenants/config/`,
};

import { useEffect } from 'react';
import useTenantStore from '../store/tenantStore';

/**
 * Custom hook to dynamically update document.title with school branding.
 * @param {string} pageName - The specific name of the current view (e.g. "Command Center")
 */
export function useTitle(pageName) {
  const { schoolName } = useTenantStore();

  useEffect(() => {
    if (pageName) {
      document.title = `${pageName} - ${schoolName || 'Genesis Portal'}`;
    } else {
      document.title = schoolName || 'Genesis Portal';
    }
  }, [pageName, schoolName]);
}

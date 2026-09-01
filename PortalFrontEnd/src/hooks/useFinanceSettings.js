import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../store/authStore';
import useTenantStore from '../store/tenantStore';
import { API_BASE_URL } from '../api/config';

/**
 * Hook that fetches and caches the school's FinanceSettings.
 *
 * Settings rarely change — we fetch once on first use and cache until
 * the tenant or auth context changes.
 *
 * Returns:
 *   { settings, isLoading, error, refetch }
 *
 * settings.cashier.momoVarianceTolerance  → '0.00'
 * settings.cashier.bankVarianceTolerance  → '0.00'
 * settings.cashier.enabled                → true/false
 */

let cachedSettings = null;
let cachedSchoolId = null;

export default function useFinanceSettings() {
  const { accessToken } = useAuthStore();
  const { activeTenant } = useTenantStore();
  const schoolId = activeTenant?.id || '__no_tenant__';

  const [settings, setSettings] = useState(() =>
    cachedSchoolId === schoolId ? cachedSettings : null
  );
  const [isLoading, setIsLoading] = useState(!cachedSettings);
  const [error, setError] = useState(null);

  const fetchSettings = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/finance/settings/`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'X-School-ID': schoolId,
        },
      });
      if (!res.ok) throw new Error(`Failed to fetch settings (${res.status})`);
      const data = await res.json();

      // Normalise to a flat, predictable shape for consumers.
      const normalised = {
        cashier: {
          enabled: data?.cashier?.enabled ?? data?.features?.cashier_sessions ?? false,
          momoVarianceTolerance: data?.cashier?.momo_variance_tolerance ?? '0.00',
          bankVarianceTolerance: data?.cashier?.bank_variance_tolerance ?? '0.00',
        },
      };
      cachedSettings = normalised;
      cachedSchoolId = schoolId;
      setSettings(normalised);
    } catch (err) {
      console.error('[useFinanceSettings]', err);
      setError(err.message);
      // Fallback: strict defaults (fail-closed)
      if (!settings) {
        const fallback = {
          cashier: {
            enabled: false,
            momoVarianceTolerance: '0.00',
            bankVarianceTolerance: '0.00',
          },
        };
        cachedSettings = fallback;
        cachedSchoolId = schoolId;
        setSettings(fallback);
      }
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, schoolId]);

  useEffect(() => {
    if (cachedSchoolId !== schoolId || !cachedSettings) {
      fetchSettings();
    }
  }, [schoolId, fetchSettings]);

  return { settings, isLoading, error, refetch: fetchSettings };
}
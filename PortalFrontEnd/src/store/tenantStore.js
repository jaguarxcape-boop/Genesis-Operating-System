import { create } from 'zustand';
import { ENDPOINTS } from '../api/config';

const useTenantStore = create((set) => ({
    schoolId: null,
    schoolName: 'Genesis Operating System',
    subdomain: null,
    logoUrl: null,
    primaryColor: '#06b6d4',
    isLoading: true,
    error: null,
    tenantNotFound: false,
    isMarketingSite: false,
    
    setSchoolId: (id) => set({ schoolId: id }),

    hydrateTenant: async () => {
        try {
            set({ isLoading: true, error: null });
            
            const hostname = window.location.hostname;
            const parts = hostname.split('.');
            
            // 1. Identify if we are on the root domain (Marketing Site Mode)
            // Bare localhost or a generic 'sms.com' without a leading school subdomain
            const isRoot = (parts.length === 1 && parts[0] === 'localhost') || 
                           (parts.length === 2 && (parts[1] === 'com' || parts[1] === 'io')); 

            if (isRoot) {
                set({ 
                    isMarketingSite: true, 
                    isLoading: false,
                    schoolName: 'Genesis Operating System' 
                });
                document.title = "Genesis OS - Institutional Grade School Management";
                let oldLink = document.querySelector("link[rel~='icon']");
                if (oldLink) {
                    const newLink = document.createElement('link');
                    newLink.rel = 'icon';
                    newLink.type = 'image/svg+xml';
                    newLink.href = '/favicon.svg';
                    document.head.removeChild(oldLink);
                    document.head.appendChild(newLink);
                }
                return;
            }

            // 2. Extract subdomain for Portal Mode
            let targetSubdomain = parts[0];
            set({ isMarketingSite: false });

            // Hit the real backend endpoint
            const response = await fetch(`${ENDPOINTS.TENANT_CONFIG}?subdomain=${targetSubdomain}`);
            
            if (!response.ok) {
                // If school not found, trigger the invalid tenant flow
                set({ 
                    isLoading: false, 
                    tenantNotFound: true,
                    isMarketingSite: false 
                });
                return;
            }

            const data = await response.json();

            set({
                schoolId: data.id,
                schoolName: data.name,
                subdomain: data.subdomain,
                logoUrl: data.logoUrl,
                primaryColor: data.primaryColor || '#06b6d4',
                motto: data.motto || '',
                address: data.address || '',
                phone: data.phone || '',
                email: data.email || '',
                isLoading: false,
                tenantNotFound: false
            });
            
            document.title = `${data.name} | Genesis OS`;
            
            let oldLink = document.querySelector("link[rel~='icon']");
            if (oldLink) {
                const newLink = document.createElement('link');
                newLink.rel = 'icon';
                if (!data.logoUrl) {
                    newLink.type = 'image/svg+xml';
                }
                newLink.href = data.logoUrl || '/favicon.svg';
                document.head.removeChild(oldLink);
                document.head.appendChild(newLink);
            }
            
        } catch (error) {
            console.error("Critical: Failed to hydrate SaaS tenant configuration", error);
            // On hard error (network), still fallback to generic
            set({ 
                error: null, 
                isLoading: false,
                schoolName: 'Genesis Operating System'
            });
        }
    }
}));

export default useTenantStore;

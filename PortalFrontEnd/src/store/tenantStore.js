import { create } from 'zustand';
import { ENDPOINTS, PLATFORM_DOMAIN } from '../api/config';

const getManifestIconSrc = (logo) => {
    if (!logo || typeof logo !== 'string') return '/icon-512.png';
    try {
        return new URL(logo, window.location.origin).href;
    } catch {
        return '/icon-512.png';
    }
};

const updateDynamicManifest = (name, color, logo) => {
    const iconSrc = getManifestIconSrc(logo);
    const manifest = {
        "name": name || "GenesisOs",
        "short_name": name ? name.split(' ')[0] : "GenesisOs",
        "description": `Official Institutional Portal for ${name || "GenesisOs"}`,
        "start_url": new URL("/", window.location.origin).href,
        "display": "standalone",
        "background_color": "#020617",
        "theme_color": color || "#0f172a",
        "icons": [
            {
                "src": iconSrc,
                "sizes": "512x512",
                "type": "image/png"
            },
            {
                "src": iconSrc,
                "sizes": "192x192",
                "type": "image/png"
            }
        ],
        "orientation": "portrait"
    };
    const stringManifest = JSON.stringify(manifest);
    const blob = new Blob([stringManifest], { type: 'application/json' });
    const manifestURL = URL.createObjectURL(blob);
    const manifestLink = document.querySelector('#dynamic-manifest');
    if (manifestLink) {
        manifestLink.setAttribute('href', manifestURL);
    }
};
const useTenantStore = create((set, get) => ({
    schoolId: null,
    schoolName: 'GenesisOs',
    subdomain: null,
    logoUrl: null,
    primaryColor: '#06b6d4',
    isLoading: true,
    error: null,
    tenantNotFound: false,
    isMarketingSite: false,
    resultsWithholdingThreshold: 0,

    setSchoolId: (id) => set({ schoolId: id }),


    hydrateTenant: async () => {
        try {
            set({ isLoading: true, error: null });

            const hostname = window.location.hostname;

            // 1. Identify if we are on the root domain (Marketing Site Mode)
            // If hostname matches the PLATFORM_DOMAIN exactly or is 'www' prefix
            const isRoot = (hostname === PLATFORM_DOMAIN) || (hostname === `www.${PLATFORM_DOMAIN}`);


            if (isRoot) {
                set({
                    isMarketingSite: true,
                    isLoading: false,
                    schoolName: 'GenesisOs'
                });
                updateDynamicManifest('GenesisOs', '#0f172a', '/icon-512.png');
                document.title = "GenesisOs | Elite Institutional Governance & Revenue Security";
                const metaDescription = document.querySelector('meta[name="description"]');
                if (metaDescription) {
                    metaDescription.setAttribute('content', "The high-fidelity operating system for modern Ghanaian institutions. Secure your revenue with our Inter-School Debt Ledger and automate your GES compliance.");
                }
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
            // Strips the platform domain suffix to get the school unique handle
            let targetSubdomain = hostname.replace(`.${PLATFORM_DOMAIN}`, '');
            set({ isMarketingSite: false });

            // SWR (Stale-While-Revalidate) Cache implementation
            const cacheKey = `tenant_config_${targetSubdomain}`;
            const cachedData = sessionStorage.getItem(cacheKey);
            if (cachedData) {
                try {
                    const data = JSON.parse(cachedData);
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
                        resultsWithholdingThreshold: data.resultsWithholdingThreshold || 0,
                        isLoading: false,
                        tenantNotFound: false
                    });
                    updateDynamicManifest(data.name, data.primaryColor, data.logoUrl);
                    document.title = `${data.name} | GenesisOs`;
                } catch (e) {
                    console.warn("Tenant cache corrupted, fetching fresh.");
                }
            }


            // Hit the real backend endpoint (Revalidation)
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
            
            // Save fresh data to cache
            sessionStorage.setItem(cacheKey, JSON.stringify(data));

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
                resultsWithholdingThreshold: data.resultsWithholdingThreshold || 0,
                isLoading: false,
                tenantNotFound: false
            });

            updateDynamicManifest(data.name, data.primaryColor, data.logoUrl);
            document.title = `${data.name} | GenesisOs`;

            // Dynamic Meta Description for Schools
            const metaDescription = document.querySelector('meta[name="description"]');
            if (metaDescription) {
                metaDescription.setAttribute('content', `Welcome to the official portal for ${data.name}. Manage academics, finance, and institutional governance powered by GenesisOs.`);
            }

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
                schoolName: 'GenesisOs'
            });
        }
    }
}));
export default useTenantStore;
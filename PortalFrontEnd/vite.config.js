import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp}'],
        runtimeCaching: [
          {
            urlPattern: /\.(?:mp4|webm)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'genesis-video-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30 // 30 Days
              },
              cacheableResponse: {
                statuses: [0, 200, 206]
              },
              rangeRequests: true // CRITICAL FOR SAFARI/CHROME
            }
          }
        ]
      }
    }),
    {
      name: 'copy-legal-markdown',
      buildStart() {
        const projectRoot = path.resolve(fileURLToPath(import.meta.url), '..')
        const repoRoot = path.resolve(projectRoot, '..')
        const publicLegalDir = path.join(projectRoot, 'public', 'legal')

        if (!fs.existsSync(publicLegalDir)) {
          fs.mkdirSync(publicLegalDir, { recursive: true })
        }

        const files = [
          { src: path.join(repoRoot, 'docs', 'legal', 'GENESIS_OS_PRIVACY_POLICY.md'), dest: path.join(publicLegalDir, 'privacy-policy.md') },
          { src: path.join(repoRoot, 'docs', 'legal', 'GENESIS_OS_TERMS_OF_SERVICE.md'), dest: path.join(publicLegalDir, 'terms-of-service.md') },
          { src: path.join(repoRoot, 'docs', 'legal', 'GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md'), dest: path.join(publicLegalDir, 'school-service-agreement.md') },
          { src: path.join(repoRoot, 'docs', 'legal', 'GENESIS_OS_DATA_PROCESSING_AGREEMENT.md'), dest: path.join(publicLegalDir, 'data-processing-agreement.md') },
          { src: path.join(repoRoot, 'docs', 'legal', 'GENESIS_OS_ORDER_FORM_TEMPLATE.md'), dest: path.join(publicLegalDir, 'order-form-template.md') }
        ]

        for (const file of files) {
          if (fs.existsSync(file.src)) {
            fs.copyFileSync(file.src, file.dest)
          }
        }
      }
    },
    {
      name: 'copy-subscription-catalog',
      // Keeps the landing page pricing section in sync with the same catalog
      // that seeds SubscriptionPlan / SubscriptionFeature on the backend
      // (`manage.py seed_subscription_catalog`). Served at
      // `${base}data/subscription_details.json`.
      buildStart() {
        const projectRoot = path.resolve(fileURLToPath(import.meta.url), '..')
        const repoRoot = path.resolve(projectRoot, '..')
        const src = path.join(repoRoot, 'docs', 'subscription', 'subscription_details.json')
        const destDir = path.join(projectRoot, 'public', 'data')

        if (!fs.existsSync(src)) return
        if (!fs.existsSync(destDir)) {
          fs.mkdirSync(destDir, { recursive: true })
        }
        fs.copyFileSync(src, path.join(destDir, 'subscription_details.json'))
      }
    }
  ],
  build: {
    outDir: path.resolve(fileURLToPath(import.meta.url), '..', '..', 'Website_Portal', 'frontend_dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(fileURLToPath(import.meta.url), '..', 'index.html'),
        learn: path.resolve(fileURLToPath(import.meta.url), '..', 'learn.html'),
      },
    },
  },
  base: '/static/',
  server: {
    port: 5173,
    // Enable wildcard host support
    host: '0.0.0.0',
    allowedHosts: true, // Allow all subdomains (e.g. school1.localhost)
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: false, // Preserve original Host header for multi-tenancy
      }
    }
  }
})

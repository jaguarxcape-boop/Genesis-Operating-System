import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

function parseDotEnvFile(envPath) {
  const values = {}
  if (!fs.existsSync(envPath)) return values
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')
    if (eqIdx <= 0) continue
    const key = line.slice(0, eqIdx).trim()
    let val = line.slice(eqIdx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"'))
      || (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    values[key] = val
  }
  return values
}

function readBackendRuntimeConfig(repoRoot, hostHeader = '') {
  const fileEnv = parseDotEnvFile(path.join(repoRoot, 'Website_Portal', '.env'))
  const getVal = (key, fallback = '') => {
    const fromProc = process.env[key]
    if (fromProc !== undefined && fromProc !== '') return fromProc
    if (fileEnv[key] !== undefined && fileEnv[key] !== '') return fileEnv[key]
    return fallback
  }
  const getBool = (key, defaultValue) => {
    const raw = getVal(key, '')
    if (!raw) return defaultValue
    return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase())
  }
  const getCsv = (key, defaultList) => {
    const raw = getVal(key, '')
    if (!raw) return defaultList
    return raw.split(',').map((s) => s.trim()).filter(Boolean)
  }

  // Strict non-secret allowlist mirroring Website_Portal/Website_Portal/urls.py::_inject_runtime_config
  return {
    parentHosts: getCsv('PARENT_HOSTS', ['genesisengine.org', 'genesisengine.net']),
    learnHosts: getCsv('LEARN_HOSTS', [
      'learn.localhost',
      'learn.genesisengine.org',
      'learn.genesisengine.net',
    ]),
    currentHost: String(hostHeader || '').split(':', 1)[0].toLowerCase(),
    environment: getVal('DJANGO_ENV', 'development'),
    learnAppUrl: getVal('LEARN_APP_URL', ''),
    answerChallengeEnabled: (
      getBool('ANSWER_CHALLENGE_ENABLED', true)
      && Boolean(getVal('OPENROUTER_API_KEY', ''))
    ),
    studyNotesStreamingEnabled: getBool('STUDY_NOTES_STREAMING_ENABLED', true),
    studyNotesChatEnabled: getBool('STUDY_NOTES_CHAT_ENABLED', false),
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'inject-backend-runtime-config',
      apply: 'serve',
      transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
          const projectRoot = path.resolve(fileURLToPath(import.meta.url), '..')
          const repoRoot = path.resolve(projectRoot, '..')
          const reqHost = ctx?.req?.headers?.host || ''
          const config = readBackendRuntimeConfig(repoRoot, reqHost)
          return {
            html,
            tags: [
              {
                tag: 'script',
                attrs: { id: 'genesis-runtime-config' },
                children: `window.__GENESIS_CONFIG__=${JSON.stringify(config)};`,
                injectTo: 'head-prepend',
              },
            ],
          }
        },
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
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

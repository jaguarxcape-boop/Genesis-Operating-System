import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import * as Sentry from '@sentry/react'
import './styles/tokens.css'
import './styles/tailwind.css'
import './styles/glassneumorphic.css'
import './styles/variables.css'
import './styles/sixty-thirty-ten.css'
import './css/neu.css'
import './index.css'
import App from './App.jsx'

const PRELOAD_RETRY_KEY = 'genesis_preload_retry_at'

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    const lastRetry = Number(window.sessionStorage.getItem(PRELOAD_RETRY_KEY) || 0)
    const now = Date.now()
    if (now - lastRetry > 30_000) {
      window.sessionStorage.setItem(PRELOAD_RETRY_KEY, String(now))
      window.location.reload()
    }
  } catch {
    // Ignore storage errors (e.g. private mode restrictions)
  }
})

const sentryDsn = import.meta.env.VITE_SENTRY_DSN

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.VITE_APP_ENV || import.meta.env.MODE || 'development',
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0.2),
    replaysSessionSampleRate: Number(import.meta.env.VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE ?? 0.1),
    replaysOnErrorSampleRate: Number(import.meta.env.VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE ?? 1.0),
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HelmetProvider>
      <Sentry.ErrorBoundary fallback={<p>Something went wrong. Please refresh and try again.</p>}>
        <App />
      </Sentry.ErrorBoundary>
    </HelmetProvider>
  </StrictMode>,
)

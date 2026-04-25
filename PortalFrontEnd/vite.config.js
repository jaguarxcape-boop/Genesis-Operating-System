import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/static/',
  server: {
    port: 5173,
    // Enable wildcard host support
    host: '0.0.0.0',
    allowedHosts: true, // Allow all subdomains (e.g. school1.localhost)
  }
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ base: './', plugins: [react(), {
  // The dev server needs inline scripts and a websocket; the built app keeps the strict policy.
  name: 'dev-without-csp', apply: 'serve',
  transformIndexHtml: (html) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
}], build: { chunkSizeWarningLimit: 1500 } })

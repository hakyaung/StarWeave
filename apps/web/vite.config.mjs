import { defineConfig } from 'vite'
export default defineConfig({
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1050 },
  server: { proxy: { '/api': 'http://127.0.0.1:4488' } },
})

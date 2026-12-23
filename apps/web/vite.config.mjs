import { defineConfig } from 'vite'
// Libraries and the star catalog change rarely, so they get their own chunks. three.js is the
// largest at about 560 kB. The limit warns when any chunk, including app code, grows past it.
const vendor = [
  ['react', /\/node_modules\/(react|react-dom|scheduler)\//],
  ['three', /\/node_modules\/three\//],
  ['catalog', /\/packages\/astronomy\/(data|hyg)\.json$/],
]
export default defineConfig({
  worker: { format: 'es' },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: (id) => vendor.find(([, pattern]) => pattern.test(id.replaceAll('\\', '/')))?.[0],
      },
    },
  },
  server: { proxy: { '/api': 'http://127.0.0.1:4488' } },
})

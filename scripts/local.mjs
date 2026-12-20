import { preview, createServer } from 'vite'
import '../services/api/server.mjs'
const dev = process.argv.includes('--dev')
const web = dev ? createServer : preview
const config = {
  host: '127.0.0.1',
  port: dev ? 5173 : 4173,
  strictPort: true,
  proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 4488) },
}
const app = await web({ root: 'apps/web', server: config, preview: config })
if (dev) await app.listen()
app.printUrls()

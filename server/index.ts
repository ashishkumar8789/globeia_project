import { mkdirSync } from 'node:fs'
import { api, serveClient } from './app.js'
import { Store } from './store.js'

const { DATABASE_PATH, PORT, SEED, TRACKING_ONLY } = process.env
if (!DATABASE_PATH) mkdirSync('data', { recursive: true })
const store = new Store(DATABASE_PATH || 'data/globeia.sqlite', undefined, SEED !== 'false')
const trackingOnly = TRACKING_ONLY === 'true' || process.argv.includes('--tracking')
const app = api(store, trackingOnly)
const port = Number(PORT ?? (trackingOnly ? 3001 : 3000))

if (!trackingOnly && process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: {
    middlewareMode: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/orders.json', '**/*.{sqlite,db}*'] },
  } })
  app.use(vite.middlewares)
} else {
  serveClient(app)
}
app.listen(port, '127.0.0.1', () => console.log('PaperTrail at http://127.0.0.1:' + port))

import express, { type ErrorRequestHandler } from 'express'
import { resolve } from 'node:path'
import type { Change } from '../shared/types.js'
import { Problem } from './rules.js'
import type { Store } from './store.js'

function field(value: unknown, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Problem(400)
  return value.trim()
}

export function serveClient(app: express.Express) {
  app.use(express.static('dist', { index: false }))
  app.get(['/', '/orders', '/orders/:ref', '/queue', '/track'], (_req, res) => {
    res.set('Cache-Control', 'no-store').sendFile(resolve('dist/index.html'))
  })
}

export function api(store: Store, trackingOnly = false) {
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  }, express.json({ limit: '8kb' }))

  const attempts = new Map<string, { start: number; count: number }>()
  app.post('/api/track', (req, res) => {
    const key = req.ip ?? 'local'
    const now = Date.now()
    for (const [ip, item] of attempts) if (item.start + 60000 <= now) attempts.delete(ip)
    const item = attempts.get(key) ?? { start: now, count: 0 }
    attempts.set(key, item)
    if (++item.count > 30) throw new Problem(429)
    const ref = field(req.body?.ref, 64).toUpperCase()
    const email = field(req.body?.email, 254)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Problem(400)
    res.json(store.track(ref, email))
  })

  if (!trackingOnly) {
    app.get('/api/orders', (req, res) => {
      const capacity = Number(req.query.capacity ?? 10)
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) throw new Problem(400)
      res.json(store.snapshot(capacity))
    })

    app.get('/api/orders/:ref', (req, res) => { res.json(store.detail(req.params.ref)) })
    app.post('/api/orders/:ref', (req, res) => {
      const { action, version, actor, reason } = req.body ?? {}
      if (Object.keys(req.body ?? {}).some(key => !['action', 'version', 'actor', 'reason'].includes(key)))
        throw new Problem(400)
      if (!['advance', 'hold', 'resume'].includes(action) || !Number.isSafeInteger(version) || version < 0)
        throw new Problem(400)
      const change: Change = { action, actor: field(actor, 80) }
      if (action === 'hold') change.reason = field(reason, 500)
      res.json(store.mutate(req.params.ref, version, change))
    })
  } else {
    app.get('/', (_req, res) => res.redirect('/track'))
    app.get(['/orders', '/orders/:ref', '/queue'], (_req, res) => res.sendStatus(404))
  }
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found' }) })
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = err instanceof Problem ? err.status : [400, 413, 415].includes(err.status) ? err.status : 503
    if (status === 503) console.error('PaperTrail request failed', err.code ?? 'unexpected failure')
    res.status(status).json({ error: status === 503 ? 'Service unavailable' : 'Request could not be completed' })
  }
  app.use(onError)
  return app
}

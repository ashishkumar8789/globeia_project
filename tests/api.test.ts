import test, { type TestContext } from 'node:test'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { api } from '../server/app.js'
import { Store } from '../server/store.js'

async function start(t: TestContext, trackingOnly = false) {
  const store = new Store(':memory:', '2027-01-11')
  const server = api(store, trackingOnly).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); store.db.close() })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const call = (path: string, body?: object) => fetch('http://127.0.0.1:' + address.port + '/api/' + path, {
    method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { store, call }
}

test('tracking-only API exposes a fixed public shape and a uniform lookup failure', async t => {
  const { call } = await start(t, true)
  assert.equal((await call('orders')).status, 404)
  assert.equal((await call('orders/PT-1004')).status, 404)
  const email = 'Lucas.Pereira@example.com'
  const found = await call('track', { ref: ' pt-1004 ', email })
  assert.equal(found.status, 200)
  assert.equal(found.headers.get('cache-control'), 'no-store')
  const data = await found.json()
  assert.deepEqual(Object.keys(data).sort(), ['current', 'guidance', 'ref', 'service', 'stages', 'status', 'target'])
  assert.match(data.status, /paused/)
  const unknown = await call('track', { ref: 'PT-00000', email })
  const wrong = await call('track', { ref: 'PT-1004', email: 'wrong@example.org' })
  assert.equal(unknown.status, 404)
  assert.equal(wrong.status, 404)
  assert.equal(await unknown.text(), await wrong.text())
  assert.equal((await call('track', { email: 'oops', ref: 'PT-1004' })).status, 400)
})

test('malformed mutations and capacities are rejected, concurrent writes have one winner', async t => {
  const { call } = await start(t)
  const path = 'orders/PT-1002'
  const valid = { version: 0, actor: 'Akira', action: 'advance' }
  for (const patch of [{ action: 'skip' }, { stage: 'DELIVERED' }, { actor: ' ' }, { version: '0' }, { action: 'hold', reason: ' ' }]) {
    assert.equal((await call(path, { ...valid, ...patch })).status, 400)
  }
  for (const capacity of [0, 51, 2.5]) assert.equal((await call('orders?capacity=' + capacity)).status, 400)
  const responses = await Promise.all([call(path, valid), call(path, valid)])
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
  const order = await (await call(path)).json()
  assert.equal(order.version, 1)
  assert.equal(order.history[0].actor, 'Akira')
})

test('database exceptions are sanitized', async t => {
  const { call, store } = await start(t)
  store.db.exec('DROP TABLE history')
  const res = await call('orders')
  assert.equal(res.status, 503)
  assert.deepEqual(await res.json(), { error: 'Service unavailable' })
})

test('direct requests cannot skip, advance held orders, or change delivered orders', async t => {
  const { call } = await start(t)
  const payload = { action: 'advance', actor: 'Sam', version: 0 }
  assert.equal((await call('orders/PT-1001', { ...payload, stage: 'DELIVERED' })).status, 400)
  assert.equal((await call('orders/PT-1009', payload)).status, 409)
  assert.equal((await call('orders/PT-1005', payload)).status, 409)
  assert.equal((await call('orders/PT-1001', { ...payload, action: 'resume' })).status, 409)
  assert.equal((await call('orders/PT-1002', { ...payload, action: 'hold' })).status, 400)
})

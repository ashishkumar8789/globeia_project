import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deadlineStatus, dueDate, validateDate, workingDays } from '../server/rules.js'
import { Store } from '../server/store.js'
import { queueFor } from '../server/queue.js'

const today = '2027-01-11'
const advance = { action: 'advance' as const, actor: 'Alex' }
const resume = { action: 'resume' as const, actor: 'Alex' }
const hold = { action: 'hold' as const, actor: 'Alex', reason: 'Need consent' }

test('receipt excluded, weekend skipped, holidays counted, all service targets applied', () => {
  assert.equal(dueDate('2026-12-24', 'POLICE_CERT'), '2027-01-07')
  assert.equal(dueDate('2026-12-31', 'APOSTILLE'), '2027-01-11')
  assert.equal(dueDate('2027-01-08', 'FINGERPRINT'), '2027-01-13')
  assert.equal(dueDate('2027-01-02', 'POLICE_CERT'), '2027-01-15')
  assert.equal(workingDays('2027-01-11', '2027-01-07'), -2)
  assert.throws(() => validateDate('2027-02-29'))
})

test('at risk includes today through two working days from today', () => {
  assert.equal(deadlineStatus('2027-01-08', today), 'overdue')
  assert.equal(deadlineStatus(today, today), 'risk')
  assert.equal(deadlineStatus('2027-01-13', today), 'risk')
  assert.equal(deadlineStatus('2027-01-14', today), 'normal')
  assert.equal(deadlineStatus('2027-01-12', '2027-01-08'), 'risk')
})

test('the 12 sample orders round-trip through SQLite with all 10 fields unchanged', t => {
  const store = new Store(':memory:', today)
  t.after(() => store.db.close())
  const sample = JSON.parse(readFileSync('orders.json', 'utf8'))
  const rows = store.db.prepare(`SELECT ref AS reference, customerName, email, service, received AS receivedOn,
    CASE WHEN held THEN 'ON_HOLD' ELSE stage END AS stage, stageSince, deadline AS neededBy,
    CASE WHEN held THEN stage END AS heldFrom, holdReason FROM orders ORDER BY ref`).all()
  assert.equal(rows.length, 12)
  assert.equal(rows[2].email, 'Mei.Tanaka@Example.com ')
  assert.deepEqual(rows.map(row => ({ ...row })), sample)
  assert.equal(store.track('PT-1003', ' Mei.Tanaka@Example.com ').ref, 'PT-1003')
})

test('sample totals include late holds, exclude deliveries, retain distinct references and normalize email', t => {
  const store = new Store(':memory:', today)
  t.after(() => store.db.close())
  const { orders, activity } = store.snapshot(10)
  assert.equal(orders.length, 12)
  assert.deepEqual(orders.filter(o => o.status === 'overdue').map(o => o.ref), ['PT-1001','PT-1009','PT-1010','PT-1012'])
  assert.deepEqual(orders.filter(o => o.status === 'risk').map(o => o.ref), ['PT-1002','PT-1003','PT-1007','PT-1008'])
  assert.equal(store.detail('PT-1005').status, 'completed')
  assert.equal(store.track('pt-1003', 'mei.tanaka@example.com').service, 'Fingerprinting')
  assert.equal(store.detail('PT-1009').holdReason, null)
  assert.deepEqual(activity, [])
})

test('the queue respects customer needs, capacity, held orders and stable ties', t => {
  const store = new Store(':memory:', today)
  t.after(() => store.db.close())
  const { orders, queue } = store.snapshot(10)
  assert.deepEqual(queue.recommendations.map(o => o.ref), [
    'PT-1001','PT-1012','PT-1010','PT-1002','PT-1003','PT-1007','PT-1008','PT-1011','PT-1006',
  ])
  assert.match(queue.recommendations[5].reason, /Customer/)
  assert.deepEqual(queue.holds.map(o => o.ref), ['PT-1009','PT-1004'])
  assert.match(queue.holds[0].suggestion, /No reason/)
  assert.deepEqual(queueFor(orders.reverse(), today, 5, new Set()).recommendations, queue.recommendations.slice(0, 5))
})

test('hold and resume work at every active stage, rejecting duplicate or invalid moves', t => {
  const store = new Store(':memory:', today)
  t.after(() => store.db.close())
  let order = store.detail('PT-1007')
  for (const stage of order.stages.slice(0, 4)) {
    assert.equal(order.stage, stage)
    assert.throws(() => store.mutate(order.ref, order.version, resume), { status: 409 })
    assert.throws(() => store.mutate(order.ref, order.version, { ...hold, reason: '  ' }), { status: 400 })
    const paused = store.mutate(order.ref, order.version, hold)
    assert.throws(() => store.mutate(order.ref, paused.version, advance), { status: 409 })
    assert.throws(() => store.mutate(order.ref, paused.version, hold), { status: 409 })
    const active = store.mutate(order.ref, paused.version, resume)
    assert.equal(active.stage, stage)
    assert.equal(active.due, order.due)
    assert.equal(active.history[1].reason, hold.reason)
    order = store.mutate(order.ref, active.version, advance)
  }
  assert.equal(order.stage, 'Delivered')
  assert.equal(order.history.length, 12)
  for (const change of [advance, hold, resume]) {
    assert.throws(() => store.mutate(order.ref, order.version, change), { status: 409 })
  }
})

test('imported hold resumes to heldFrom with no invented history or SLA extension', t => {
  const store = new Store(':memory:', today)
  t.after(() => store.db.close())
  const order = store.mutate('PT-1009', 0, resume)
  assert.equal(order.stage, 'Documents checked')
  assert.equal(order.stageSince, today)
  assert.equal(order.due, '2027-01-06')
  assert.equal(order.history.length, 1)
  assert.equal(order.history[0].event, 'Resumed at Documents checked')
})

test('a failed audit insert rolls back the order change', t => {
  const store = new Store(':memory:', today)
  t.after(() => store.db.close())
  const before = store.detail('PT-1001')
  store.db.exec("CREATE TRIGGER fail BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT,'test'); END")
  assert.throws(() => store.mutate(before.ref, 0, advance))
  assert.deepEqual(store.detail(before.ref), before)
})

test('empty database has no orders or recommendations', t => {
  const store = new Store(':memory:', today, false)
  t.after(() => store.db.close())
  assert.deepEqual(store.snapshot(10).orders, [])
  assert.deepEqual(store.snapshot(10).queue.recommendations, [])
})

test('reopening SQLite preserves edits and never reimports the samples', t => {
  const folder = mkdtempSync(join(tmpdir(), 'papertrail-'))
  t.after(() => rmSync(folder, { recursive: true }))
  const path = join(folder, 'test.sqlite')
  const first = new Store(path, today)
  const saved = first.mutate('PT-1001', 0, advance)
  first.db.exec("UPDATE orders SET email=lower(trim(email)); PRAGMA user_version=2")
  first.db.close()
  const second = new Store(path, today)
  try {
    assert.deepEqual(second.detail('PT-1001'), saved)
    assert.equal(second.db.prepare("SELECT email FROM orders WHERE ref='PT-1003'").get()?.email, 'Mei.Tanaka@Example.com ')
    assert.equal(second.snapshot(10).orders.length, 12)
  } finally {
    second.db.close()
  }
})

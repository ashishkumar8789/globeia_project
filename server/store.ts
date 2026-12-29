import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Activity, Change, Detail, Snapshot } from '../shared/types.js'
import {
  businessDate, customerView, Problem, stageCodes, stages, services, summarize, transition,
  validateDate, workingDays, type RecordRow,
} from './rules.js'
import { queueFor } from './queue.js'

const schema = `
  CREATE TABLE orders (
    ref TEXT PRIMARY KEY,
    customerName TEXT NOT NULL,
    email TEXT NOT NULL,
    service TEXT NOT NULL CHECK(service IN ('POLICE_CERT','APOSTILLE','FINGERPRINT')),
    received TEXT NOT NULL,
    deadline TEXT,
    stage TEXT NOT NULL CHECK(stage IN ('RECEIVED','DOCS_CHECKED','SUBMITTED','ISSUED','DELIVERED')),
    stageSince TEXT NOT NULL,
    held INTEGER NOT NULL CHECK(held IN (0,1)),
    holdReason TEXT,
    version INTEGER NOT NULL DEFAULT 0,
    CHECK (stageSince >= received),
    CHECK (held = 0 OR stage <> 'DELIVERED'),
    CHECK (held = 1 OR holdReason IS NULL),
    CHECK (version = 0 OR held = 0 OR length(trim(coalesce(holdReason,''))) > 0)
  ) STRICT;
  CREATE TABLE history (
    id INTEGER PRIMARY KEY,
    ref TEXT NOT NULL REFERENCES orders(ref),
    actor TEXT NOT NULL,
    event TEXT NOT NULL,
    reason TEXT,
    at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX order_history ON history(ref, id);
`

function readSample() {
  return JSON.parse(readFileSync('orders.json', 'utf8'))
}

function loadSample(db: DatabaseSync) {
  const insert = db.prepare(`INSERT INTO orders
    (ref,customerName,email,service,received,deadline,stage,stageSince,held,holdReason)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
  for (const order of readSample()) {
    const held = order.stage === 'ON_HOLD'
    const stage = held ? order.heldFrom : order.stage
    if (!stageCodes.includes(stage) || !Object.hasOwn(services, order.service))
      throw new Error('Unknown stage or service in orders.json')
    insert.run(order.reference, order.customerName, order.email,
      order.service, validateDate(order.receivedOn), order.neededBy && validateDate(order.neededBy),
      stage, validateDate(order.stageSince), Number(held), order.holdReason)
  }
}

// Version 2 normalized emails on import. Restore only matching sample addresses.
function restoreSampleEmails(db: DatabaseSync) {
  const restore = db.prepare('UPDATE orders SET email=? WHERE ref=? AND email=?')
  for (const { reference, email } of readSample()) {
    const normalized = email.trim().toLowerCase()
    if (email !== normalized) restore.run(email, reference, normalized)
  }
}

const columns = 'ref, service, received, deadline, stage, stageSince, held, holdReason, version'

export class Store {
  readonly db: DatabaseSync

  constructor(path: string, readonly today = businessDate, seed = true) {
    validateDate(today)
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000')
    this.transaction(() => {
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      if (version === 0) {
        this.db.exec(schema)
        if (seed) loadSample(this.db)
      } else if (version === 2) {
        restoreSampleEmails(this.db)
      } else if (version !== 3) {
        throw new Error('Incompatible database. Set DATABASE_PATH to a new file for the Globeia dataset.')
      }
      if (version !== 3) this.db.exec('PRAGMA user_version=3')
    })
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private get(ref: string) {
    const row = this.db.prepare('SELECT ' + columns + ' FROM orders WHERE ref=?').get(ref) as RecordRow | undefined
    if (!row) throw new Problem(404)
    return row
  }

  private history(ref?: string) {
    const query = `SELECT h.ref, h.actor, h.at, h.event, o.service, ${ref ? 'h.reason' : 'NULL AS reason'}
      FROM history h JOIN orders o ON o.ref=h.ref
      ${ref ? 'WHERE h.ref=? ORDER BY h.id DESC' : 'ORDER BY h.id DESC LIMIT 6'}`
    const items = this.db.prepare(query).all(...(ref ? [ref] : [])) as Activity[]
    return items.map(item => ({ ...item, service: services[item.service as keyof typeof services].name }))
  }

  snapshot(capacity: number): Snapshot {
    const rows = this.db.prepare('SELECT ' + columns + ' FROM orders ORDER BY ref').all() as RecordRow[]
    const orders = rows.map(row => summarize(row, this.today))
    const missingReasons = new Set(rows.filter(row => row.held && !row.holdReason).map(row => row.ref))
    return {
      date: this.today, stages, orders, activity: this.history(),
      queue: queueFor(orders, this.today, capacity, missingReasons),
    }
  }

  detail(ref: string): Detail {
    const row = this.get(ref)
    const order = summarize(row, this.today)
    return {
      ...order, stages, date: this.today, version: row.version, received: row.received,
      remaining: workingDays(this.today, order.due), holdReason: row.holdReason, history: this.history(ref),
    }
  }

  mutate(ref: string, version: number, change: Change) {
    return this.transaction(() => {
      const row = this.get(ref)
      if (version !== row.version) throw new Problem(409)
      const { next, event } = transition(row, change, this.today)
      const result = this.db.prepare(`UPDATE orders SET stage=?,stageSince=?,held=?,holdReason=?,version=version+1
        WHERE ref=? AND version=?`).run(next.stage, next.stageSince, next.held, next.holdReason, ref, version)
      if (result.changes !== 1) throw new Problem(409)
      this.db.prepare('INSERT INTO history (ref,actor,event,reason,at) VALUES (?,?,?,?,?)')
        .run(ref, change.actor, event, next.holdReason, new Date().toISOString())
      return this.detail(ref)
    })
  }

  track(ref: string, email: string) {
    const row = this.db.prepare('SELECT ' + columns + ' FROM orders WHERE ref=? AND lower(trim(email))=?')
      .get(ref.trim().toUpperCase(), email.trim().toLowerCase()) as RecordRow | undefined
    if (!row) throw new Problem(404)
    return customerView(row, this.today)
  }
}

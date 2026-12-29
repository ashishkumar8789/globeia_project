import type { Change, Order, SlaStatus, TrackingResult } from '../shared/types.js'

export const businessDate = process.env.BUSINESS_DATE ?? '2027-01-11'

export const services = {
  POLICE_CERT: { name: 'Police certificate', days: 10 },
  APOSTILLE: { name: 'Apostille', days: 7 },
  FINGERPRINT: { name: 'Fingerprinting', days: 3 },
}

export const stageCodes = ['RECEIVED', 'DOCS_CHECKED', 'SUBMITTED', 'ISSUED', 'DELIVERED'] as const
export const stages = ['Received', 'Documents checked', 'Submitted', 'Issued', 'Delivered']
type Stage = typeof stageCodes[number]

export type RecordRow = {
  ref: string
  service: keyof typeof services
  received: string
  stage: Stage
  stageSince: string
  deadline: string | null
  held: number
  holdReason: string | null
  version: number
}

export class Problem extends Error {
  constructor(public status: number) { super('Request could not be completed') }
}

export function validateDate(value: string) {
  const date = new Date(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || isNaN(+date) || date.toISOString().slice(0, 10) !== value)
    throw new Error('Expected a valid YYYY-MM-DD date')
  return value
}

function isWeekday(date: Date) {
  return date.getUTCDay() !== 0 && date.getUTCDay() !== 6
}

// Receipt day is day zero, even on a weekday. ISO dates keep local time zones out of the calculation.
export function dueDate(received: string, service: keyof typeof services) {
  const cursor = new Date(received)
  let remaining = services[service].days
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    if (isWeekday(cursor)) remaining--
  }
  return cursor.toISOString().slice(0, 10)
}

// Signed weekday count in (start, end]. Only the partial week needs iteration.
export function workingDays(start: string, end: string): number {
  if (end < start) return -workingDays(end, start)
  const cursor = new Date(start)
  const days = (+new Date(end) - +cursor) / 86400000
  let count = Math.floor(days / 7) * 5
  for (let i = 0; i < days % 7; i++) {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    if (isWeekday(cursor)) count++
  }
  return count
}

export function deadlineStatus(due: string, today: string): SlaStatus {
  if (due < today) return 'overdue'
  return workingDays(today, due) <= 2 ? 'risk' : 'normal'
}

export function summarize(row: RecordRow, today: string): Order {
  const due = dueDate(row.received, row.service)
  return {
    ref: row.ref, service: services[row.service].name, stage: stages[stageCodes.indexOf(row.stage)],
    stageSince: row.stageSince, held: Boolean(row.held), due, deadline: row.deadline,
    status: row.stage === 'DELIVERED' ? 'completed' : deadlineStatus(due, today),
  }
}

// A hold is a flag over the last active stage. Resume cannot skip or reset that stage.
export function transition(row: RecordRow, change: Change, today: string) {
  if (row.stage === 'DELIVERED' || row.stageSince > today) throw new Problem(409)
  if (Boolean(row.held) !== (change.action === 'resume')) throw new Problem(409)

  const index = stageCodes.indexOf(row.stage)
  const next = { ...row, stageSince: today, version: row.version + 1 }
  let event: string
  switch (change.action) {
    case 'advance':
      next.stage = stageCodes[index + 1]
      event = stages[index] + ' → ' + stages[index + 1]
      break
    case 'hold':
      if (!change.reason?.trim()) throw new Problem(400)
      next.held = 1
      next.holdReason = change.reason.trim()
      event = 'Placed on hold at ' + stages[index]
      break
    case 'resume':
      next.held = 0
      next.holdReason = null
      event = 'Resumed at ' + stages[index]
      break
    default:
      throw new Problem(400)
  }
  return { next, event }
}

const customerSteps = ['Order received', 'Documents checked', 'Request submitted', 'Document ready', 'Delivered']
const nextSteps = [
  'We’ll check your documents next.',
  'Your documents have been checked. We’ll submit your request next.',
  'Your request has been submitted. We’re waiting for your document to be issued.',
  'Your document is ready. Delivery is the final step.',
  'Your order has been delivered. No further action is needed.',
]

export function customerView(row: RecordRow, today: string): TrackingResult {
  const current = stageCodes.indexOf(row.stage)
  const target = dueDate(row.received, row.service)
  let guidance = nextSteps[current]
  if (row.held) guidance = 'Your order is paused. Please contact the team with your order reference for help.'
  if (current !== 4 && target < today) guidance += ' The original target has passed. Please contact us for an updated date.'
  return {
    ref: row.ref, service: services[row.service].name, stages: customerSteps, current,
    status: row.held ? 'Your order is paused' : customerSteps[current], target, guidance,
  }
}

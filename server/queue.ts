import type { Order, Recommendation, Snapshot } from '../shared/types.js'
import { deadlineStatus, stages, workingDays } from './rules.js'

const actions = [
  'Check the documents for completeness.',
  'Submit the request to the issuing authority.',
  'Follow up with the issuing authority.',
  'Arrange delivery and confirm receipt.',
]

function earliest(order: Order) {
  return order.deadline && order.deadline < order.due ? order.deadline : order.due
}

function priority(a: Order, b: Order) {
  return earliest(a).localeCompare(earliest(b)) ||
    a.stageSince.localeCompare(b.stageSince) || a.ref.localeCompare(b.ref)
}

function describe(date: string, today: string) {
  if (date === today) return 'Due today'
  const days = Math.abs(workingDays(today, date))
  if (days === 0) return date < today ? 'Past due' : 'Due this weekend'
  const unit = days === 1 ? ' day' : ' days'
  return date < today ? days + unit + ' overdue' : 'Due in ' + days + unit
}

export function queueFor(orders: Order[], today: string, capacity: number, missingReasons: Set<string>): Snapshot['queue'] {
  function recommend(order: Order): Recommendation {
    const date = earliest(order)
    const source = date < order.due ? 'Customer' : 'SLA'
    let suggestion = actions[stages.indexOf(order.stage)]
    if (order.held) {
      suggestion = missingReasons.has(order.ref)
        ? 'No reason recorded. Confirm the blocker before resuming.'
        : 'Review the hold reason and resume if resolved.'
    }
    return {
      ...order, urgency: deadlineStatus(date, today),
      reason: source + ' · ' + describe(date, today), suggestion,
    }
  }

  const active = orders.filter(o => !o.held && o.status !== 'completed')
  const holds = orders.filter(o => o.held)
  return {
    capacity,
    recommendations: active.sort(priority).slice(0, capacity).map(recommend),
    holds: holds.sort(priority).map(recommend),
    explanation: 'The earlier of the SLA and customer deadlines comes first. Ties favor the longest time in a stage, then order reference. Days count weekdays only. Holds are reviewed separately.',
  }
}

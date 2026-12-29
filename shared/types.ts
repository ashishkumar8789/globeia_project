export type SlaStatus = 'overdue' | 'risk' | 'normal' | 'completed'

export type Order = {
  ref: string
  service: string
  stage: string
  stageSince: string
  held: boolean
  due: string
  deadline: string | null
  status: SlaStatus
}

export type Recommendation = Order & {
  reason: string
  suggestion: string
  urgency: SlaStatus
}

export type Action = 'advance' | 'hold' | 'resume'
export type Change = { action: Action; actor: string; reason?: string }

export type Activity = {
  ref: string
  service: string
  actor: string
  event: string
  at: string
  reason: string | null
}

export type Detail = Order & {
  date: string
  stages: string[]
  version: number
  received: string
  remaining: number
  holdReason: string | null
  history: Activity[]
}

export type Snapshot = {
  date: string
  stages: string[]
  orders: Order[]
  activity: Activity[]
  queue: {
    capacity: number
    recommendations: Recommendation[]
    holds: Recommendation[]
    explanation: string
  }
}

export type TrackingResult = {
  ref: string
  service: string
  stages: string[]
  current: number
  status: string
  target: string
  guidance: string
}

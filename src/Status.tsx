import { CheckCircle2, CircleAlert, CirclePause, Clock, TriangleAlert } from 'lucide-react'
import type { SlaStatus } from '../shared/types'

const indicators = {
  overdue: { label: 'Overdue', icon: CircleAlert },
  risk: { label: 'At risk', icon: TriangleAlert },
  normal: { label: 'On track', icon: Clock },
  completed: { label: 'Delivered', icon: CheckCircle2 },
  held: { label: 'On hold', icon: CirclePause },
}

export function Status({ status }: { status: SlaStatus | 'held' }) {
  const { label, icon: Icon } = indicators[status]
  return <span className={'badge ' + status}><Icon size={14} aria-hidden />{label}</span>
}

export function Stage({ stage }: { stage: string }) {
  return <span className="stage">{stage}</span>
}

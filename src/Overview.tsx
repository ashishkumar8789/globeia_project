import { ArrowUpRight, CalendarDays, ChevronRight, CirclePause, ClipboardList, ClockAlert, TriangleAlert } from 'lucide-react'
import { formatDate, Heading, More } from './ui'
import type { ReactNode } from 'react'

const metrics = [
  { label: 'Open orders', filter: 'open', icon: ClipboardList },
  { label: 'Overdue orders', filter: 'overdue', icon: ClockAlert },
  { label: 'At-risk orders', filter: 'risk', icon: TriangleAlert },
  { label: 'On-hold orders', filter: 'held', icon: CirclePause },
] as const

type OverviewProps = {
  date: string
  counts: Record<typeof metrics[number]['filter'], number>
  pipeline: { stage: string; count: number }[]
  preview: { ref: string; service: string; reason: string; tone: string }[]
  children?: ReactNode
}

export function Overview({ date, counts, pipeline, preview, children }: OverviewProps) {
  const total = pipeline.reduce((sum, row) => sum + row.count, 0)
  const max = Math.max(1, ...pipeline.map(row => row.count))
  return <>
    <Heading title="Operations overview" description="Monitor order progress, deadlines, and today’s priorities.">
      <div className="date-label row"><CalendarDays size={17} aria-hidden />{formatDate(date, true)}</div>
    </Heading>
    <div className="stack">
      <section className="metrics" aria-label="Order totals">
        {metrics.map(({ label, filter, icon: Icon }) =>
          <a className={'panel metric ' + filter} href={filter === 'held' ? '/orders?stage=On+hold' : '/orders?status=' + filter} key={filter}>
            <span className="metric-icon"><Icon size={22} aria-hidden /></span>
            <span>{label}<strong>{counts[filter]}</strong></span>
            <ArrowUpRight size={17} className="metric-arrow" aria-hidden />
          </a>)}
      </section>
      <div className="summary">
        <section className="panel pipeline">
          <div className="between panel-head"><h2>Order pipeline</h2><span>{total} orders</span></div>
          {total ? <div className="bars">
            {pipeline.map(({ stage, count }) =>
              <a key={stage} href={'/orders?stage=' + encodeURIComponent(stage)}>
                {stage}
                <span className="bar-track"><span style={{ width: 100 * count / max + '%' }} /></span>
                <strong>{count}</strong>
              </a>)}
          </div> : <p className="empty">No orders yet.</p>}
        </section>
        <section className="panel preview">
          <div className="between panel-head"><h2>Today’s action queue</h2><More href="/queue">View queue</More></div>
          {preview.length ? <ol>
            {preview.map((item, i) => <li key={item.ref}>
              <a href={'/orders/' + encodeURIComponent(item.ref)} className="row">
                <span className="rank">{i + 1}</span>
                <div className="preview-order"><strong>{item.ref}</strong><small>{item.service}</small></div>
                <span className={'reason ' + item.tone}>{item.reason}</span>
                <ChevronRight size={16} aria-hidden />
              </a>
            </li>)}
          </ol> : <p className="empty">No orders in the active queue.</p>}
        </section>
      </div>
      {children}
    </div>
  </>
}

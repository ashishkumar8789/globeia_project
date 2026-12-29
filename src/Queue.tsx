import { ArrowRight, CirclePause, Info } from 'lucide-react'
import type { Recommendation } from '../shared/types'
import { Heading, More, formatDate } from './ui'
import { Stage } from './Status'

function QueueItem({ order, rank }: { order: Recommendation; rank?: number }) {
  const href = '/orders/' + encodeURIComponent(order.ref) + '?from=' + encodeURIComponent(location.pathname + location.search)
  return <li className="queue-item">
    <span className="rank">{rank ?? <CirclePause size={16} aria-hidden />}</span>
    <div className="queue-order">
      <strong>{order.ref}</strong>
      <span>{order.service}</span>
      <Stage stage={order.stage} />
    </div>
    <dl className="deadlines">
      <div><dt>SLA due</dt><dd>{formatDate(order.due)}</dd></div>
      <div><dt>Customer</dt><dd>{order.deadline ? formatDate(order.deadline) : 'Not set'}</dd></div>
    </dl>
    <div className="priority">
      <strong className={'reason ' + order.urgency}>{order.reason}</strong>
      <p>{order.suggestion}</p>
    </div>
    <a className="btn" href={href} aria-label={'View order ' + order.ref}>
      View order <ArrowRight size={15} aria-hidden />
    </a>
  </li>
}

type QueueProps = {
  capacity: number
  recommendations: Recommendation[]
  holds: Recommendation[]
  explanation: string
}

export function HoldPreview({ holds }: { holds: Recommendation[] }) {
  if (!holds.length) return null
  return <section className="panel hold-preview">
    <div className="between panel-head">
      <h2>Hold review <span className="count">{holds.length}</span></h2>
      <More href="/orders?stage=On+hold">View holds</More>
    </div>
    <ul>{holds.slice(0, 3).map(order =>
      <li key={order.ref}>
        <a href={'/orders/' + order.ref}>
          <span className="row"><CirclePause size={17} aria-hidden />{order.ref}</span>
          <span>{order.service}</span>
          <span className={'reason ' + order.urgency}>{order.reason}</span>
          <span className="muted">{order.suggestion}</span>
          <ArrowRight size={16} aria-hidden />
        </a>
      </li>
    )}</ul>
  </section>
}

export function Queue({ capacity, recommendations, holds, explanation }: QueueProps) {
  return <>
    <Heading title="Today’s action queue" description="Focus on the orders that need your attention most.">
      <label className="row capacity">Capacity
        <select value={capacity} onChange={event => location.assign('/queue?capacity=' + event.target.value)}>
          {[5, 10, 15, 20, 25, 50].map(value => <option key={value} value={value}>{value} orders</option>)}
        </select>
      </label>
    </Heading>
    <div className="stack">
      <div className="queue-info row"><Info size={18} aria-hidden />{explanation}</div>
      <section className="panel">
        <h2 className="panel-head">Recommended orders <span className="count">{recommendations.length}</span></h2>
        {recommendations.length ? <ol>
          {recommendations.map((order, i) => <QueueItem key={order.ref} order={order} rank={i + 1} />)}
        </ol> : <p className="empty">No active orders need attention.</p>}
      </section>
      <section className="panel">
        <h2 className="panel-head" id="holds">Hold review <span className="count">{holds.length}</span></h2>
        {holds.length ? <ul>{holds.map(order => <QueueItem key={order.ref} order={order} />)}</ul>
          : <p className="empty">No holds to review.</p>}
      </section>
    </div>
  </>
}

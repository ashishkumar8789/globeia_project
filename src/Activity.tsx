import { ArrowRight, CirclePause, FilePlus2, Play } from 'lucide-react'
import type { Activity } from '../shared/types'
import { More } from './ui'

function Event({ item }: { item: Activity }) {
  const Icon = item.event === 'Order received' ? FilePlus2 : item.event.startsWith('Placed on hold') ? CirclePause :
    item.event.startsWith('Resumed') ? Play : ArrowRight
  return <div className="row event"><Icon size={15} aria-hidden />{item.event}</div>
}

function Timestamp({ at }: { at: string }) {
  return <time dateTime={at}>{new Date(at).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', year: 'numeric',
  })}</time>
}

export function Recent({ items }: { items: Activity[] }) {
  if (!items.length) return null
  return <section className="panel">
    <div className="between panel-head">
      <h2>Recent activity</h2><More href="/orders">View all orders</More>
    </div>
    <table className="activity">
      <thead><tr><th>Order reference</th><th>Service</th><th>Activity</th><th>Changed by</th><th>Time</th></tr></thead>
      <tbody>{items.map((item, i) => <tr key={i}>
        <td data-label="Order reference"><a className="link" href={'/orders/' + item.ref}>{item.ref}</a></td>
        <td data-label="Service">{item.service}</td>
        <td data-label="Activity"><Event item={item} /></td>
        <td data-label="Changed by">{item.actor}</td>
        <td data-label="Time"><Timestamp at={item.at} /></td>
      </tr>)}</tbody>
    </table>
  </section>
}

export function Audit({ items }: { items: Activity[] }) {
  return <section className="panel">
    <h2 className="panel-head">Audit history</h2>
    <ol className="audit">
      {items.map((item, i) => <li key={i}>
        <div className="between"><Event item={item} /><Timestamp at={item.at} /></div>
        <p>By {item.actor}</p>
        {item.reason && <div className="audit-reason">{item.reason}</div>}
      </li>)}
    </ol>
    {!items.length && <p className="empty">No changes recorded in PaperTrail yet.</p>}
  </section>
}

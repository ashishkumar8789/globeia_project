import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Detail, Snapshot } from '../shared/types'
import { request } from './api'
import { Shell } from './Shell'
import { Overview } from './Overview'
import { Recent } from './Activity'
import { Queue, HoldPreview } from './Queue'
import { Orders } from './Orders'
import { OrderDetail } from './Detail'
import { Tracking } from './Tracking'
import { formatDate, Loading, LoadError } from './ui'
import './base.css'
import './ui.css'
import './overview.css'
import './orders.css'
import './detail.css'
import './queue.css'
import './tracking.css'

const path = location.pathname.replace(/\/$/, '') || '/'
const detailPage = path.startsWith('/orders/')
const capacity = Number(new URLSearchParams(location.search).get('capacity'))
const limit = path === '/queue' && [5, 10, 15, 20, 25, 50].includes(capacity) ? capacity : 10

function Dashboard({ data }: { data: Snapshot }) {
  const { date, orders, stages, queue, activity } = data
  const counts = {
    open: orders.filter(o => o.status !== 'completed').length,
    overdue: orders.filter(o => o.status === 'overdue').length,
    risk: orders.filter(o => o.status === 'risk').length,
    held: orders.filter(o => o.held).length,
  }
  const pipeline = stages.map(stage => ({ stage, count: orders.filter(o => o.stage === stage).length }))
  const preview = queue.recommendations.slice(0, 5).map(item => ({
    ...item, reason: item.reason.replace(/^SLA · /, ''), tone: item.urgency,
  }))
  return <Overview date={date} counts={counts} pipeline={pipeline} preview={preview}>
    <HoldPreview holds={queue.holds} />
    <Recent items={activity} />
  </Overview>
}

function Operations() {
  const [data, setData] = useState<Snapshot | Detail>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)

  useEffect(() => {
    if (detailPage || !('BroadcastChannel' in window)) return
    const channel = new BroadcastChannel('papertrail-orders')
    channel.onmessage = () => retry(n => n + 1)
    return () => channel.close()
  }, [])

  useEffect(() => {
    let active = true
    setError('')
    const load = detailPage
      ? request<Detail>('/api' + path, undefined, { 404: 'This order could not be found.' })
      : request<Snapshot>('/api/orders?capacity=' + limit)
    load.then(result => { if (active) setData(result) })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [attempt])

  return <Shell date={data && formatDate(data.date)}>
    {error ? <LoadError message={error} retry={() => retry(attempt + 1)} /> :
      !data ? <Loading /> :
      'history' in data ? <OrderDetail initial={data} stages={data.stages} /> :
      path === '/orders' ? <Orders orders={data.orders} stages={data.stages} /> :
      path === '/queue' ? <Queue {...data.queue} /> : <Dashboard data={data} />}
  </Shell>
}

const titles: Record<string, string> = {
  '/': 'Operations overview', '/orders': 'All orders', '/queue': 'Today’s action queue', '/track': 'Track your order',
}
document.title = (titles[path] ?? 'Order details') + ' · PaperTrail'
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
createRoot(document.getElementById('root')!).render(path === '/track' ? <Tracking /> : <Operations />)

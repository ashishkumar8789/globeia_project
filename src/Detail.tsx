import { useCallback, useState } from 'react'
import { ArrowLeft, ArrowRight, CirclePause, Play } from 'lucide-react'
import type { Action, Change, Detail } from '../shared/types'
import { Audit } from './Activity'
import { Confirm } from './Confirm'
import { Status } from './Status'
import { formatDate, Heading, Progress, Toast } from './ui'
import { request } from './api'

export function OrderDetail({ initial, stages }: { initial: Detail; stages: string[] }) {
  const [order, setOrder] = useState(initial)
  const [action, setAction] = useState<Action>()
  const [toast, setToast] = useState('')
  const dismiss = useCallback(() => setToast(''), [])
  const current = stages.indexOf(order.stage)
  const complete = order.status === 'completed'
  const from = new URLSearchParams(location.search).get('from') ?? ''
  const back = /^\/(orders|queue)(\?|$)/.test(from) ? from : '/'
  const days = Math.abs(order.remaining)
  const remaining = days === 0 ? (order.due < order.date ? 'Past due' : 'Due today') :
    days + ' working day' + (days === 1 ? '' : 's') + (order.remaining < 0 ? ' overdue' : ' remaining')

  async function submit(change: Change) {
    const result = await request<Detail>('/api/orders/' + order.ref, { ...change, version: order.version }, {
      400: 'Check the name and any required reason, then try again.',
      409: 'The order has changed or this action is no longer available. Reload to review its current status.',
    })
    setOrder(result)
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('papertrail-orders')
      channel.postMessage('changed')
      channel.close()
    }
    setAction(undefined)
    setToast(change.action === 'advance' ? 'Order moved to ' + result.stage + '.' :
      change.action === 'hold' ? 'Order placed on hold.' : 'Order resumed.')
  }

  return <>
    <a href={back} className="link back"><ArrowLeft size={16} aria-hidden />
      {back.startsWith('/queue') ? 'Back to queue' : back.startsWith('/orders') ? 'Back to orders' : 'Back to overview'}
    </a>
    <Heading title={order.ref} description={order.service}>
      {!complete && <div className="row actions">
        {order.held ? <button className="btn primary" onClick={() => setAction('resume')}>
          <Play size={16} aria-hidden />Resume order
        </button> : <>
          <button className="btn" onClick={() => setAction('hold')}><CirclePause size={17} aria-hidden />Place on hold</button>
          <button className="btn primary" onClick={() => setAction('advance')}>Advance order<ArrowRight size={17} aria-hidden /></button>
        </>}
      </div>}
    </Heading>
    <div className="stack">
      <section className="panel progress">
        <div className="between panel-head"><h2>Order progress</h2><Status status={order.status} /></div>
        <Progress stages={stages} current={current} />
        {order.held && <div className="hold">
          <strong>On hold since {formatDate(order.stageSince)}</strong>
          <p>{order.holdReason ?? 'No reason was recorded in the original order. Confirm the blocker before resuming.'}</p>
        </div>}
      </section>
      <section className="panel">
        <h2 className="panel-head">Key dates</h2>
        <dl className="dates">
          <div><dt>Order received</dt><dd>{formatDate(order.received)}</dd></div>
          <div><dt>{order.held ? 'On hold since' : 'Stage since'}</dt><dd>{formatDate(order.stageSince)}</dd></div>
          <div><dt>SLA due date</dt><dd>{formatDate(order.due)}</dd></div>
          <div><dt>Customer deadline</dt><dd>{order.deadline ? formatDate(order.deadline) : 'Not set'}</dd></div>
          <div><dt>SLA time</dt>
            <dd className={'reason ' + order.status}>{complete ? 'Delivered' : remaining}</dd>
          </div>
        </dl>
      </section>
      <Audit items={order.history} />
    </div>
    {action && <Confirm orderRef={order.ref} action={action} stage={order.stage}
      next={stages[current + 1]} close={() => setAction(undefined)} submit={submit} />}
    {toast && <Toast text={toast} dismiss={dismiss} />}
  </>
}

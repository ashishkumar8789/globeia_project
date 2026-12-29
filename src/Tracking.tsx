import { useState, type FormEvent } from 'react'
import { CalendarDays, Search } from 'lucide-react'
import { Brand } from './Shell'
import { formatDate, Progress } from './ui'
import { request } from './api'

import type { TrackingResult } from '../shared/types'

export function Tracking() {
  const [order, setOrder] = useState<TrackingResult>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const ref = String(data.get('ref')).trim()
    const email = String(data.get('email')).trim()
    if (!ref) return setError('Enter the order reference from your confirmation email.')
    setError('')
    setBusy(true)
    try {
      setOrder(await request<TrackingResult>('/api/track', { ref, email }, {
        400: 'Enter a valid order reference and email address.',
        404: 'We couldn’t find a match. Check the reference and email address and try again.',
        429: 'Too many attempts. Please wait a minute before trying again.',
      }))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="portal">
    <header><Brand /></header>
    <main>
      {order ? <div className="track-result stack" aria-live="polite">
        <div>
          <p>{order.ref} · {order.service}</p>
          <h1 tabIndex={-1} ref={node => { node?.focus() }}>{order.status}</h1>
        </div>
        <Progress stages={order.stages} current={order.current} />
        <div className="target">
          <div className="row"><CalendarDays size={18} aria-hidden />{order.current === 4 ? 'Original target date' : 'Estimated target date'}</div>
          <h2>{formatDate(order.target)}</h2>
          <p>{order.guidance}</p>
        </div>
        <button className="link" onClick={() => setOrder(undefined)}>
          <Search size={16} aria-hidden />Track another order
        </button>
      </div> : <form className="stack" onSubmit={submit} aria-busy={busy}>
        <div>
          <h1>Track your order</h1>
          <p>Enter your order reference and the email address you used when placing your order.</p>
        </div>
        <label>Order reference
          <input name="ref" maxLength={64} autoComplete="off" spellCheck={false} required disabled={busy} />
        </label>
        <label>Email address
          <input name="email" type="email" autoComplete="email" maxLength={254} required disabled={busy} />
        </label>
        {error && <div role="alert" className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Checking your order…' : 'Track my order'}
        </button>
      </form>}
    </main>
  </div>
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { RequestError } from './api'

import type { Action, Change } from '../shared/types'

type ConfirmProps = {
  action: Action
  orderRef: string
  stage: string
  next?: string
  close: () => void
  submit: (change: Change) => Promise<void>
}

export function Confirm({ action, orderRef, stage, next, close, submit }: ConfirmProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [stale, setStale] = useState(false)
  const title = { hold: 'Place on hold', resume: 'Resume order', advance: 'Advance order' }[action]
  const summary = {
    hold: 'Place ' + orderRef + ' on hold at ' + stage + '?',
    resume: 'Resume work on ' + orderRef + ' at ' + stage + '?',
    advance: 'Move ' + orderRef + ' from ' + stage + ' to ' + next + '?',
  }[action]

  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || stale) return
    const form = new FormData(event.currentTarget)
    const actor = String(form.get('actor')).trim()
    const reason = String(form.get('reason') ?? '').trim()
    if (!actor) return setMessage('Enter your name to confirm this action.')
    if (action === 'hold' && !reason) return setMessage('Enter a reason for placing this order on hold.')
    setBusy(true)
    setMessage('')
    try {
      await submit({ action, actor, ...(reason && { reason }) })
    } catch (err) {
      if (err instanceof RequestError && err.status === 409) setStale(true)
      setMessage((err as Error).message)
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="confirm" aria-labelledby="dialog-heading"
    aria-describedby="summary" onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={confirm} className="stack" aria-busy={busy}>
      <div>
        <div className="between">
          <h2 id="dialog-heading">{title}</h2>
          <button className="icon-btn" type="button" aria-label="Close" onClick={close} disabled={busy}><X size={18} /></button>
        </div>
        <p id="summary">{summary}</p>
      </div>
      <label>Your name
        <input required maxLength={80} name="actor" disabled={busy} autoComplete="name" autoFocus />
      </label>
      {action === 'hold' && <label>Reason for hold
        <textarea required maxLength={500} name="reason" disabled={busy} />
      </label>}
      {message && <div role="alert" className="error">{message}</div>}
      <div className="row">
        <button type="button" className="btn" disabled={busy} onClick={close}>Cancel</button>
        {stale ? <button type="button" className="btn primary" onClick={() => location.reload()}>Reload order</button> :
          <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Confirm ' + action}</button>}
      </div>
    </form>
  </dialog>
}

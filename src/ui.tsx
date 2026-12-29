import { ArrowRight, Check, CheckCircle2, CircleAlert, LoaderCircle, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

export const formatDate = (iso: string, long = false) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC', month: long ? 'long' : 'short', day: 'numeric', year: 'numeric',
    weekday: long ? 'long' : undefined,
  })

export function Heading({ title, description, children }: {
  title: string; description?: string; children?: ReactNode
}) {
  return <header className="between page-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {children}
  </header>
}

export function More({ href, children }: { href: string; children: ReactNode }) {
  return <a className="link" href={href}>{children}<ArrowRight size={16} aria-hidden /></a>
}

export function Progress({ stages, current }: { stages: readonly string[]; current: number }) {
  return <ol className="steps" aria-label="Order progress">
    {stages.map((stage, index) => <li key={stage}
      className={index < current ? 'past' : index === current ? 'current' : ''}
      aria-current={index === current ? 'step' : undefined}>
      <span aria-hidden>{index < current ? <Check size={16} /> : index + 1}</span>
      {index < current && <span className="sr">Completed step </span>}
      {stage}
    </li>)}
  </ol>
}

export function Loading({ children = 'Loading orders…' }: { children?: ReactNode }) {
  return <div role="status" className="empty"><LoaderCircle className="spin" aria-hidden /> <p>{children}</p></div>
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="empty panel" role="alert">
    <CircleAlert aria-hidden className="error" />
    <h2>Couldn’t load this page</h2><p>{message}</p>
    <button className="btn" onClick={retry}>Try again</button>
  </div>
}

export function Toast({ text, dismiss }: { text: string; dismiss: () => void }) {
  useEffect(() => {
    const timeout = window.setTimeout(dismiss, 5000)
    return () => window.clearTimeout(timeout)
  }, [text, dismiss])
  return <div className="toast row" role="status">
    <CheckCircle2 size={19} aria-hidden />{text}
    <button className="icon-btn" aria-label="Dismiss notification" onClick={dismiss}><X size={16}/></button>
  </div>
}

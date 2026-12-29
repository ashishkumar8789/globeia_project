import { useEffect, useRef, type ReactNode } from 'react'
import { CalendarDays, ClipboardList, LayoutDashboard, ListOrdered, Menu, Search, X } from 'lucide-react'

export function Brand() {
  return <span className="brand"><img src="/papertrail.svg" width="34" height="34" alt="" />PaperTrail</span>
}

const navigation = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/orders', label: 'All orders', icon: ClipboardList },
  { href: '/queue', label: 'Today’s queue', icon: ListOrdered },
  { href: '/track', label: 'Customer tracking', icon: Search },
]

function Navigation({ date, close }: { date?: string; close?: () => void }) {
  return <div className="nav-content">
    <div className="between">
      <a href="/" aria-label="PaperTrail overview"><Brand /></a>
      {close && <button className="icon-btn" onClick={close} aria-label="Close navigation"><X /></button>}
    </div>
    <nav aria-label="Main">
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = location.pathname === href || (href !== '/' && location.pathname.startsWith(href + '/'))
        return <a key={href} href={href} aria-current={active ? 'page' : undefined}>
          <Icon size={19} aria-hidden />{label}
        </a>
      })}
    </nav>
    <div className="business-date row">
      <CalendarDays size={19} aria-hidden />
      <div><small>Business date</small><strong>{date ?? '—'}</strong></div>
    </div>
  </div>
}

export function Shell({ children, date }: { children: ReactNode; date?: string }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const close = () => drawer.current?.close()
  useEffect(() => {
    const desktop = matchMedia('(min-width: 1001px)')
    desktop.addEventListener('change', close)
    return () => desktop.removeEventListener('change', close)
  }, [])

  return <>
    <a className="skip" href="#main">Skip to content</a>
    <aside className="sidebar"><Navigation date={date} /></aside>
    <div className="workspace">
      <header className="row mobile-header">
        <button className="icon-btn" aria-label="Open navigation" onClick={() => drawer.current?.showModal()}>
          <Menu size={22} />
        </button>
        <a href="/"><Brand /></a>
      </header>
      <dialog className="drawer" ref={drawer} aria-label="Navigation" onClick={event => {
        if (event.target === drawer.current) close()
      }}>
        <Navigation date={date} close={close} />
      </dialog>
      <main id="main">{children}</main>
    </div>
  </>
}

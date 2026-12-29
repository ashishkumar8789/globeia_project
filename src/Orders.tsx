import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Search } from 'lucide-react'
import { Heading, formatDate } from './ui'
import { Stage, Status } from './Status'
import type { Order } from '../shared/types'

const columns = [
  ['ref', 'Order reference'], ['service', 'Service'], ['stage', 'Current stage'],
  ['due', 'SLA due date'], ['deadline', 'Customer deadline'], ['status', 'SLA status'],
] as const
type Column = typeof columns[number][0]

const statuses = {
  open: 'Open', overdue: 'Overdue', risk: 'At risk', normal: 'On track', completed: 'Delivered',
}

export function Orders({ orders, stages }: { orders: Order[]; stages: string[] }) {
  const [params, setParams] = useState(() => new URLSearchParams(location.search))
  const search = params.get('q') ?? ''
  const stage = params.get('stage') ?? ''
  const service = params.get('service') ?? ''
  const status = params.get('status') ?? ''
  const sort = (columns.find(([key]) => params.get('sort') === key)?.[0] ?? 'due')
  const desc = params.get('desc') === '1'
  const filters = !!(search || stage || service || status)
  const services = [...new Set(orders.map(o => o.service))].sort()

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    history.replaceState(null, '', '/orders' + (next.size ? '?' + next : ''))
    setParams(next)
  }
  function toggleSort(key: Column) {
    update({ sort: key, desc: sort === key && !desc ? '1' : '' })
  }
  function clear() {
    update({ q: '', service: '', status: '', stage: '' })
  }

  function compare(a: Order, b: Order) {
    if (sort === 'stage') return stages.indexOf(a.stage) - stages.indexOf(b.stage)
    if (sort === 'status') return statuses[a.status].localeCompare(statuses[b.status])
    return (a[sort] ?? '').localeCompare(b[sort] ?? '', 'en', { numeric: true })
  }

  const results = orders.filter(o =>
    (!stage || (stage === 'On hold' ? o.held : o.stage === stage)) &&
    (!service || o.service === service) &&
    (!status || (status === 'open' ? o.status !== 'completed' : o.status === status)) &&
    (o.ref + ' ' + o.service).toLowerCase().includes(search.trim().toLowerCase()),
  ).sort((a, b) => {
    if (sort === 'deadline' && !a.deadline !== !b.deadline) return a.deadline ? -1 : 1
    return (desc ? -1 : 1) * compare(a, b) || a.ref.localeCompare(b.ref)
  })

  return <>
    <Heading title="All orders" description="Search orders and review their progress and deadlines." />
    <section className="panel">
      <div className="filters">
        <label className="search"><span className="sr">Search by reference or service</span>
          <Search size={17} aria-hidden />
          <input type="search" value={search} onChange={e => update({ q: e.target.value })} placeholder="Search reference or service" />
        </label>
        <select aria-label="Stage" value={stage} onChange={e => update({ stage: e.target.value })}>
          <option value="">All stages</option>
          {[...stages, 'On hold'].map(s => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="SLA status" value={status} onChange={e => update({ status: e.target.value })}>
          <option value="">All SLA statuses</option>
          {Object.entries(statuses).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <select aria-label="Service" value={service} onChange={e => update({ service: e.target.value })}>
          <option value="">All services</option>
          {services.map(s => <option key={s}>{s}</option>)}
        </select>
        <button className="link" disabled={!filters} onClick={clear}>Clear filters</button>
      </div>
      <div className="between results">
        <span role="status">{results.length} {results.length === 1 ? 'order' : 'orders'}</span>
        <div className="row mobile-sort">
          <select aria-label="Sort by" value={sort} onChange={e => update({ sort: e.target.value })}>
            {columns.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
          <button className="icon-btn" aria-label={desc ? 'Sort ascending' : 'Sort descending'} onClick={() => toggleSort(sort)}>
            {desc ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
          </button>
        </div>
      </div>
      {results.length ? <table className="orders">
        <thead><tr>
          {columns.map(([key, title]) => {
            const Icon = key === sort ? desc ? ArrowDown : ArrowUp : ArrowUpDown
            return <th key={key} scope="col" aria-sort={key === sort ? desc ? 'descending' : 'ascending' : undefined}>
              <button onClick={() => toggleSort(key)}>{title}<Icon size={13} aria-hidden /></button>
            </th>
          })}
          <th scope="col"><span className="sr">Details</span></th>
        </tr></thead>
        <tbody>{results.map(order => {
          const href = '/orders/' + encodeURIComponent(order.ref) + '?from=' + encodeURIComponent(location.pathname + location.search)
          return <tr key={order.ref}>
            <td data-label="Order reference"><a className="link" href={href}>{order.ref}</a></td>
            <td data-label="Service">{order.service}</td>
            <td data-label="Current stage"><div className="stage-cell"><Stage stage={order.stage} />{order.held && <Status status="held" />}</div></td>
            <td data-label="SLA due date">{formatDate(order.due)}</td>
            <td data-label="Customer deadline">{order.deadline ? formatDate(order.deadline) : 'Not set'}</td>
            <td data-label="SLA status"><Status status={order.status} /></td>
            <td><a className="link view" href={href} aria-label={'View order ' + order.ref}>
              View <ChevronRight size={14} aria-hidden />
            </a></td>
          </tr>
        })}</tbody>
      </table> : <div className="empty"><h2>{filters ? 'No matching orders' : 'No orders yet'}</h2>
        {filters && <><p>Try a different search or remove the filters.</p><button className="btn" onClick={clear}>Show all orders</button></>}
      </div>}
    </section>
  </>
}

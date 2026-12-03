import { useEffect, useState } from 'react'
import { diffWordsWithSpace } from 'diff'
import { Activity, BellRing, ChevronRight, Trash2, Check, AlertCircle, TrendingUp } from 'lucide-react'
import { send } from '../core/messages'
import type { History as Entry, Monitor, Settings } from '../core/model'
import { date, Empty, External, messageFor, money, notice } from './common'
import type { Strings } from './i18n'

function Compare({ row, t }: { row: Entry; t: Strings }) {
  if (!row.before && !row.after) return null
  const before = row.before?.text ?? ''
  const after = row.after?.text ?? ''
  const comparable = !!row.before && !!row.after
  const priceChanged = row.before?.price && row.after?.price && row.before.price.amount !== row.after.price.amount
  const parts = !comparable ? [] : priceChanged
    ? [{ value: before, removed: true, added: false }, { value: after, added: true, removed: false }]
    : diffWordsWithSpace(before, after, { timeout: 120 })
  const added = parts?.filter(part => part.added && part.value.trim()) ?? []
  const removed = parts?.filter(part => part.removed && part.value.trim()) ?? []
  const summary = !comparable ? t.baselineComparison : !parts ? t.diffUnavailable
    : t.changeCount.replace('{added}', String(added.length)).replace('{removed}', String(removed.length))
  return <section className="panel detail-panel">
    <div className="section-header"><h2>{t.comparison}</h2></div>
    <p className="comparison-summary">{summary}</p>
    {comparable && parts && <div className="compare changed-content">
      <div><h3>{t.removed}</h3>{removed.length ? <ul>{removed.map((part, index) =>
        <li key={index}><del className="diff-del">{part.value.trim()}</del></li>)}</ul> : <p>{t.noRemoved}</p>}</div>
      <div><h3>{t.added}</h3>{added.length ? <ul>{added.map((part, index) =>
        <li key={index}><ins className="diff-add">{part.value.trim()}</ins></li>)}</ul> : <p>{t.noAdded}</p>}</div>
    </div>}
    <details className="snapshot-details">
      <summary>{t.fullSnapshot}</summary>
      <div className="compare">
        <div><h3>{t.before}</h3><p>{row.before ? before || '—' : t.noSnapshot}</p></div>
        <div><h3>{t.after}</h3><p>{row.after ? after || '—' : t.noSnapshot}</p></div>
      </div>
    </details>
  </section>
}

function PriceHistory({ monitor, rows, settings, t }: { monitor: Monitor; rows: Entry[]; settings: Settings; t: Strings }) {
  const current = monitor.snapshot?.price
  const previous = monitor.previousPrice
  const percent = previous?.amount && current ? (current.amount / previous.amount - 1) * 100 : undefined
  const points = rows.filter(row => row.price && row.price.currency === current?.currency).slice().reverse()
  const values = points.map(row => row.price!.amount)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const earliest = points[0]?.at ?? 0
  const duration = (points.at(-1)?.at ?? earliest) - earliest
  const coords = points.map(row => [24 + ((row.at - earliest) / (duration || 1)) * 552,
    108 - (max === min ? 42 : 84 * (row.price!.amount - min) / (max - min))])
  return <section className="panel detail-panel"><div className="section-header"><h2><TrendingUp size={19} />{t.priceHistory}</h2></div>
    <div className="price-grid">{[
      [t.originalPrice, money(monitor.original, settings.lang)], [t.previousPrice, money(previous, settings.lang)],
      [t.currentPrice, money(current, settings.lang)], [t.priceDiff, percent === undefined ? '—' : new Intl.NumberFormat(settings.lang,
        { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 2 }).format(percent / 100)]
    ].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    {points.length ? <>
      <svg className="price-chart" viewBox="0 0 600 130" role="img" aria-label={t.priceHistory}>
        {[24, 66, 108].map(y => <line key={y} x1="24" x2="576" y1={y} y2={y} className="chart-grid" />)}
        <polyline fill="none" points={coords.map(point => point.join(',')).join(' ')} className="chart-line" />
        {coords.length === 1 && <circle cx={coords[0][0]} cy={coords[0][1]} r="4" fill="var(--primary)" />}
      </svg>
      <div className="chart-axis"><span>{date(points[0].at, settings.lang)}</span><span>{date(points.at(-1)?.at, settings.lang)}</span></div>
    </> : <p className="muted">{t.emptyChart}</p>}
  </section>
}

export function HistoryView({ monitor, selected, settings, t, refresh }: {
  monitor: Monitor; selected?: string; settings: Settings; t: Strings; refresh: () => void
}) {
  const [rows, setRows] = useState<Entry[]>([])
  const [record, setRecord] = useState<Entry>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [count, setCount] = useState(20)
  const [filter, setFilter] = useState('all')
  useEffect(() => {
    let ignore = false
    void send<Entry[]>({ type: 'history', id: monitor.id }).then(value => { if (!ignore) setRows(value) })
      .catch(problem => { if (!ignore) setError(messageFor(t, problem)) }).finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [monitor.id, monitor.last, t])
  useEffect(() => {
    if (!selected) return
    let ignore = false
    void send<Entry | undefined>({ type: 'record', id: selected }).then(async value => {
      if (ignore || value?.monitorId !== monitor.id) return
      setRecord(value)
      if (value.unread) { await send({ type: 'read', id: value.id }); refresh() }
    }).catch(problem => { if (!ignore) setError(messageFor(t, problem)) })
    return () => { ignore = true }
  }, [selected, monitor.id, refresh, t])
  async function select(id: string) {
    try {
      const value = await send<Entry | undefined>({ type: 'record', id })
      setRecord(value)
      if (value?.unread) {
        await send({ type: 'read', id })
        setRows(previous => previous.map(row => row.id === id ? { ...row, unread: false } : row))
        refresh()
      }
    } catch (problem) { setError(messageFor(t, problem)) }
  }
  async function remove(id: string) {
    if (!window.confirm(t.confirmRecord)) return
    try {
      await send({ type: 'removeRecord', id })
      setRows(previous => previous.filter(row => row.id !== id))
      if (record?.id === id) setRecord(undefined)
      refresh()
    } catch (problem) { setError(messageFor(t, problem)) }
  }
  const filtered = filter === 'all' ? rows : rows.filter(row => filter === 'change' ? row.events.length > 0 : row.kind === filter)
  return <div className="stack">
    <div className="page-title"><div><h1>{monitor.rule.title}</h1><p>{new URL(monitor.rule.url).hostname} · {t[monitor.rule.mode]}</p></div>
      <External url={monitor.rule.url} label={t.open} /></div>
    <div className="time-info"><span>{t.lastSuccess} <strong>{date(monitor.success, settings.lang)}</strong></span>
      <span>{t.next} <strong>{date(monitor.rule.paused ? undefined : monitor.next, settings.lang)}</strong></span></div>
    {error && <p role="alert" className="error">{error}</p>}
    {monitor.rule.mode === 'price' && <PriceHistory monitor={monitor} rows={rows} settings={settings} t={t} />}
    {record && <Compare key={record.id} row={record} t={t} />}
    <section className="panel">
      <div className="section-header"><h2><Activity size={19} />{t.history}</h2><select aria-label={t.status} value={filter}
        onChange={e => { setFilter(e.target.value); setCount(20) }}>
        <option value="all">{t.allActivity}</option><option value="change">{t.changed}</option>
        <option value="failure">{t.failed}</option><option value="success">{t.success}</option></select></div>
      {loading ? <p className="inner muted">{t.loading}</p> : !filtered.length ? <Empty title={t.noHistory} /> : <ul className="entry-list">
        {filtered.slice(0, count).map(row => <li key={row.id} className={record?.id === row.id ? 'selected' : ''}>
          <button className="entry" onClick={() => void select(row.id)}>
            <span className={'surface-icon ' + (row.error ? 'rose' : row.events.length ? 'violet' : 'mint')}>
              {row.error ? <AlertCircle size={16} /> : row.events.length ? <BellRing size={16} /> : <Check size={16} />}</span>
            <span><strong>{notice(row, t)} {row.unread && <i className="unread-dot" />}</strong>
              <small>{date(row.at, settings.lang)}{row.error ? ' · ' + t[row.error] : ''}{row.price ? ' · ' + money(row.price, settings.lang) : ''}</small></span>
            <ChevronRight size={16} className="entry-arrow" />
          </button>
          <button className="icon-button" aria-label={t.delete} onClick={() => void remove(row.id)}><Trash2 size={16} /></button>
        </li>)}
      </ul>}
      {filtered.length > count && <div className="inner"><button className="button secondary" onClick={() => setCount(count + 20)}>{t.expand}</button></div>}
    </section>
  </div>
}

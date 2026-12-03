import { useCallback, useEffect, useState } from 'react'
import { Activity, ArrowUpRight, Bell, CircleAlert, CircleHelp, Clock3, ExternalLink, Globe2, LayoutGrid, ListFilter,
  MoreHorizontal, Pause, Plus, Radio, Search, Settings2, ShieldCheck, Zap } from 'lucide-react'
import { send, type Draft, type Message, type Summary } from '../core/messages'
import { CATEGORIES, defaults, newRule, type Monitor } from '../core/model'
import { applyPreferences, Brand, date, Empty, messageFor, Modal, money, notice } from './common'
import { HistoryView } from './History'
import { strings, type Strings } from './i18n'
import { requestAccess, RuleForm } from './RuleForm'
import { Help, Settings } from './Settings'

const readRoute = () => new URLSearchParams(location.hash.slice(1))
const historyLink = (id: string, record?: string) => '#history=' + id + (record ? '&record=' + record : '')
const nav = [['monitors', LayoutGrid], ['activity', Activity], ['settings', Settings2], ['help', CircleHelp]] as const
type Run = (message: Message, success?: string) => Promise<void>

function MonitorList({ state, t, add, edit, run }: {
  state: Summary; t: Strings; add: () => void; edit: (monitor: Monitor) => void; run: Run
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('recent')
  const active = state.monitors.filter(item => !item.rule.paused)
  const failures = active.filter(item => item.error)
  const visible = state.monitors.filter(({ rule, error }) =>
    (rule.title + ' ' + rule.url).toLowerCase().includes(query.trim().toLowerCase()) &&
    (!category || category === rule.category) &&
    (!status || status === (rule.paused ? 'paused' : error ? 'errors' : 'active')))
    .sort((a, b) => sort === 'name' ? a.rule.title.localeCompare(b.rule.title, state.settings.lang)
      : sort === 'next' ? (a.rule.paused ? Infinity : a.next) - (b.rule.paused ? Infinity : b.next) : b.created - a.created)
  const last = Math.max(0, ...state.monitors.map(item => item.last ?? 0))
  const next = active.length ? Math.min(...active.map(item => item.next)) : undefined
  const stats = [
    { label: t.total, value: state.monitors.length, icon: LayoutGrid, tone: 'violet' },
    { label: t.active, value: active.length, icon: Radio, tone: 'mint' },
    { label: t.paused, value: state.monitors.length - active.length, icon: Pause, tone: 'amber' },
    { label: t.detected, value: state.changes, icon: Zap, tone: 'cyan' },
    { label: t.unread, value: state.unread, icon: Bell, tone: 'violet' },
    { label: t.errors, value: failures.length, icon: CircleAlert, tone: 'rose' }
  ]
  return <div className="stack">
    <div className="dashboard-hero">
      <div><h1>{t.overview}</h1><p>{t.overviewHint}</p></div>
      <button className="button hero-add" onClick={add}><Plus size={18} />{t.add}</button>
      <div className="radar" aria-hidden="true"><i /><i /><i /><i /><b /><em /></div>
    </div>
    <div className="stat-grid">{stats.map(({ label, value, icon: Icon, tone }) =>
      <article className="panel stat" key={label}><div className={'surface-icon ' + tone}><Icon size={18} /></div>
        <strong>{new Intl.NumberFormat(state.settings.lang).format(value)}</strong><span>{label}</span></article>)}</div>
    <div className="time-info"><span><Clock3 size={16} />{t.last} <strong>{date(last, state.settings.lang)}</strong></span>
      <span><Activity size={16} />{t.next} <strong>{date(next, state.settings.lang)}</strong></span></div>
    <section className="panel monitor-panel">
      <div className="section-header"><h2>{t.allMonitors} <span className="count">{visible.length}</span></h2></div>
      <div className="filters">
        <label className="search"><Search size={17} /><input type="search" aria-label={t.search} value={query} placeholder={t.search} onChange={e => setQuery(e.target.value)} /></label>
        <select aria-label={t.category} value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">{t.allCategories}</option>{CATEGORIES.map(item => <option key={item} value={item}>{t[item]}</option>)}</select>
        <select aria-label={t.status} value={status} onChange={e => setStatus(e.target.value)}><option value="">{t.allStatuses}</option>
          <option value="active">{t.active}</option><option value="paused">{t.paused}</option><option value="errors">{t.errors}</option></select>
        <label className="sort"><ListFilter size={17} /><select aria-label={t.sort} value={sort} onChange={e => setSort(e.target.value)}>
          <option value="recent">{t.recentFirst}</option><option value="name">{t.nameOrder}</option><option value="next">{t.nextOrder}</option></select></label>
      </div>
      {!state.monitors.length ? <Empty title={t.noMonitors} description={t.noMonitorsHint}>
        <button className="button primary" onClick={add}><Plus size={16} />{t.add}</button></Empty> : !visible.length ? <Empty title={t.noMatch} /> :
        <div className="table-wrap"><table><thead><tr><th>{t.monitor}</th><th>{t.category}</th><th>{t.status}</th>
          <th>{t.last}</th><th>{t.next}</th><th><span className="sr-only">{t.actions}</span></th></tr></thead>
          <tbody>{visible.map(item => {
            const { rule } = item
            const snapshot = item.snapshot
            const detail = snapshot?.price ? money(snapshot.price, state.settings.lang) : snapshot?.availability
              ? t[snapshot.availability === 'in' ? 'available' : snapshot.availability === 'out' ? 'unavailable' : 'unknownStock'] : t[rule.mode]
            const stateLabel = rule.paused ? 'paused' : item.error ? 'errors' : 'active'
            return <tr key={item.id}>
              <td data-label={t.monitor}><div className="site-cell"><span className="surface-icon violet"><Globe2 size={18} /></span>
                <div><a className="site-title" href={historyLink(item.id)}>{rule.title}</a><small>{new URL(rule.url).hostname} · {detail}</small></div></div></td>
              <td data-label={t.category}>{t[rule.category]}</td>
              <td data-label={t.status}><span title={item.error ? t[item.error] : undefined} className={'status ' + stateLabel}><i />{t[stateLabel]}</span>
                {item.error && !rule.paused && <small className="row-error">{t[item.error]}</small>}</td>
              <td data-label={t.last}>{date(item.last, state.settings.lang)}</td>
              <td data-label={t.next}>{date(rule.paused ? undefined : item.next, state.settings.lang)}</td>
              <td className="row-actions"><details className="menu" onToggle={e => {
                const current = e.currentTarget
                if (current.open) document.querySelectorAll<HTMLDetailsElement>('details.menu[open]').forEach(node => { if (node !== current) node.open = false })
              }} onKeyDown={e => { if (e.key === 'Escape') { e.currentTarget.open = false; e.currentTarget.querySelector('summary')?.focus() } }}>
                <summary className="icon-button" aria-label={t.more + ' · ' + rule.title}><MoreHorizontal size={20} /></summary>
                <div className="menu-items" onClick={e => { const menu = e.currentTarget.closest('details'); if (menu) menu.open = false }}>
                  <button onClick={() => edit(item)}>{t.edit}</button>
                  <button disabled={rule.paused} onClick={() => void run({ type: 'check', id: item.id }, t.checkDone)}>{t.check}</button>
                  <button onClick={() => {
                    if (!rule.paused) { void run({ type: 'pause', id: item.id, paused: true }); return }
                    void requestAccess(rule.url).then(() => run({ type: 'pause', id: item.id, paused: false }))
                      .catch(() => edit(item))
                  }}>{rule.paused ? t.resume : t.pause}</button>
                  {item.error === 'permission' && <button onClick={() => {
                    void requestAccess(rule.url).then(() => run({ type: 'check', id: item.id }, t.checkDone)).catch(() => edit(item))
                  }}>{t.access}</button>}
                  <a href={historyLink(item.id)}>{t.history}</a>
                  <a href={rule.url} target="_blank" rel="noreferrer">{t.open}<ExternalLink size={14} /></a>
                  <button onClick={() => void run({ type: 'duplicate', id: item.id })}>{t.duplicate}</button>
                  <button className="danger-text" onClick={() => { if (window.confirm(t.confirmDelete)) void run({ type: 'delete', id: item.id }) }}>{t.delete}</button>
                </div>
              </details></td>
            </tr>
          })}</tbody></table></div>}
    </section>
  </div>
}

export function Dashboard() {
  const [state, setState] = useState<Summary>()
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [route, setRoute] = useState(readRoute)
  const [editor, setEditor] = useState<{ id?: string; draft?: Draft }>()
  const t = strings(state?.settings.lang ?? defaults.lang)
  const refresh = useCallback(() => {
    void send<Summary>({ type: 'state' }).then(value => { setState(value); applyPreferences(value.settings) })
      .catch(() => setError(strings('en').loadError))
  }, [])
  useEffect(() => {
    refresh()
    const handle = () => setRoute(readRoute())
    addEventListener('hashchange', handle)
    addEventListener('focus', refresh)
    const timer = setInterval(() => { if (!document.hidden) refresh() }, 25_000)
    return () => { removeEventListener('hashchange', handle); removeEventListener('focus', refresh); clearInterval(timer) }
  }, [refresh])
  useEffect(() => {
    const id = route.get('draft')
    if (id) {
      void send<Draft | undefined>({ type: 'draft', id }).then(draft => setEditor({ draft })).catch(problem => setError(messageFor(t, problem)))
      location.replace('#monitors')
    } else if (route.has('new')) {
      setEditor({})
      location.replace('#monitors')
    }
  }, [route, t])
  const run: Run = async (message, success) => {
    setToast('')
    setError('')
    try { await send(message); setToast(success ?? t.done) }
    catch (problem) { setError(messageFor(t, problem)) }
    finally { refresh() }
  }
  const selectedMonitor = state?.monitors.find(item => item.id === route.get('history'))
  const editMonitor = state?.monitors.find(item => item.id === editor?.id)
  const area = route.has('history') ? 'history' : nav.find(([key]) => route.has(key))?.[0] ?? 'monitors'
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand-link" href="#monitors"><Brand /></a>
      <span className="nav-label">{t.workspace}</span>
      <nav aria-label={t.workspace}>{nav.map(([key, Icon]) =>
        <a key={key} href={'#' + key} className={key === area || (key === 'monitors' && area === 'history') ? 'current' : ''}
          aria-label={t[key]} aria-current={key === area ? 'page' : undefined}><Icon size={19} /><span>{t[key]}</span>
          {key === 'activity' && !!state?.unread && <b>{state.unread}</b>}</a>)}</nav>
      <div className="side-footer"><span className="side-status"><ShieldCheck size={16} />{t.local}</span><p>{t.netNote}</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><a href="#monitors" className="breadcrumb"><span className="top-icon"><Radio size={17} /></span>ChangeBeacon</a>
        <div><a href="#activity" className="icon-button top-bell" aria-label={t.unread + ' ' + (state?.unread ?? 0)}>
          <Bell size={19} />{!!state?.unread && <i className="unread-dot" />}</a><a className="icon-button top-settings" href="#settings" aria-label={t.settings}><Settings2 size={19} /></a></div></header>
      <div className="content">
        {error && <div role="alert" className="banner error">{error}<button className="button secondary" onClick={() => { setError(''); refresh() }}>{state ? t.close : t.retry}</button></div>}
        {toast && <div role="status" className="banner success-text">{toast}<button className="button secondary" onClick={() => setToast('')}>{t.close}</button></div>}
        {!state && !error && <p role="status">{t.loading}</p>}
        {state && area === 'monitors' && <MonitorList state={state} t={t} add={() => setEditor({})} edit={item => setEditor({ id: item.id })} run={run} />}
        {state && area === 'activity' && <div className="stack"><div className="page-title"><div><h1>{t.activity}</h1><p>{t.recent}</p></div>
          <button className="button secondary" disabled={!state.unread} onClick={() => void run({ type: 'read' })}>{t.markRead}</button></div>
          <section className="panel">{state.recent.length ? <ul className="entry-list">{state.recent.map(row => {
            const item = state.monitors.find(monitor => monitor.id === row.monitorId)
            return item && <li key={row.id}><a className="entry" href={historyLink(item.id, row.id)}><span className="surface-icon violet"><Bell size={16} /></span>
              <span><strong>{item.rule.title} {row.unread && <i className="unread-dot" />}</strong>
                <small>{notice(row, t)} · {date(row.at, state.settings.lang)}</small></span><ArrowUpRight size={17} className="entry-arrow" /></a></li>
          })}</ul> : <Empty title={t.noUpdates} />}</section></div>}
        {state && area === 'history' && (selectedMonitor
          ? <HistoryView key={selectedMonitor.id} monitor={selectedMonitor} settings={state.settings} t={t} refresh={refresh} selected={route.get('record') ?? undefined} />
          : <Empty title={t.missing} />)}
        {state && area === 'settings' && <Settings state={state} t={t} refresh={refresh} />}
        {area === 'help' && <Help t={t} />}
      </div>
    </main>
    {state && editor && <Modal title={editMonitor ? t.editHeading : t.addHeading} t={t} close={() => setEditor(undefined)}>
      <RuleForm id={editMonitor?.id} initial={editMonitor?.rule ?? { ...newRule(state.settings.interval), ...editor.draft?.rule }}
        preview={editor.draft?.preview} t={t} onSave={() => { setEditor(undefined); setToast(t.done); refresh() }} cancel={() => setEditor(undefined)} />
    </Modal>}
  </div>
}

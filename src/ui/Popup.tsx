import { web } from '../core/web'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Bell, Crosshair, Globe2, Plus, Settings2 } from 'lucide-react'
import { send, type Summary } from '../core/messages'
import { publicUrl } from '../core/model'
import { applyPreferences, Brand, date, messageFor, notice } from './common'
import { strings } from './i18n'

const open = (hash: string) => web.tabs.create({ url: web.runtime.getURL('dashboard.html') + '#' + hash })
export function Popup() {
  const [state, setState] = useState<Summary>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const t = strings(state?.settings.lang ?? 'en')
  useEffect(() => { void send<Summary>({ type: 'state' }).then(value => {
    setState(value); applyPreferences(value.settings)
  }).catch(problem => setError(messageFor(strings('en'), problem))) }, [])
  const execute = async (action: () => Promise<unknown>) => {
    setBusy(true)
    try { await action(); window.close() }
    catch (problem) { setError(messageFor(t, problem)) }
    finally { setBusy(false) }
  }
  const fromPage = (pick: boolean) => execute(async () => {
    const [tab] = await web.tabs.query({ active: true, currentWindow: true })
    if (!tab?.url || tab.id === undefined) throw new Error('selectTab')
    const url = publicUrl(tab.url)
    await send(pick ? { type: 'pick', tab: tab.id } : { type: 'page', url, title: tab.title ?? '' })
  })
  return <main className="popup">
    <div className="popup-hero"><Brand /><p>{t.tagline}</p>
      <button className="icon-button popup-settings" aria-label={t.settings} onClick={() => void execute(() => open('settings'))}><Settings2 size={18} /></button></div>
    <div className="popup-body">
      <div className="popup-stats">{[[t.total, state?.monitors.length], [t.active, state?.monitors.filter(item => !item.rule.paused).length], [t.unread, state?.unread]].map(([label, value]) =>
        <div key={label}><strong>{value ?? '—'}</strong><small>{label}</small></div>)}</div>
      <button className="button primary" disabled={busy} onClick={() => void fromPage(false)}><Globe2 size={17} />{t.currentPage}</button>
      <div className="popup-actions"><button className="button secondary" disabled={busy} onClick={() => void fromPage(true)}><Crosshair size={16} />{t.pick}</button>
        <button className="button secondary" disabled={busy} onClick={() => void execute(() => open('new'))}><Plus size={16} />{t.addNew}</button></div>
      {error && <p role="alert" className="error">{error}</p>}
      <section className="popup-recent"><h2><Bell size={17} />{t.recent}</h2>
        {state?.recent.length ? <ul className="entry-list">{state.recent.slice(0, 3).map(row => <li key={row.id}>
          <button className="entry" onClick={() => void execute(() => open('history=' + row.monitorId + '&record=' + row.id))}>
            <span><strong>{state.monitors.find(item => item.id === row.monitorId)?.rule.title} {row.unread && <i className="unread-dot" />}</strong>
              <small>{notice(row, t)} · {date(row.at, state.settings.lang, true)}</small></span><ArrowUpRight size={15} className="entry-arrow" /></button></li>)}</ul>
          : <p role="status" className="muted">{state ? t.noUpdates : error ? t.loadError : t.loading}</p>}
      </section>
      <button className="button secondary dashboard-link" disabled={busy} onClick={() => void execute(() => open('monitors'))}>{t.openDashboard}<ArrowUpRight size={16} /></button>
    </div>
  </main>
}

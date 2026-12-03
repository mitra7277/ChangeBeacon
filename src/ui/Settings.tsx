import { web } from '../core/web'
import { useState } from 'react'
import { Bell, Database, Download, Globe, HardDrive, Info, Palette, Upload } from 'lucide-react'
import { EVENTS, MAX_IMPORT, type Settings as Preferences } from '../core/model'
import { send, type Message, type Summary } from '../core/messages'
import { download, messageFor } from './common'
import type { Strings } from './i18n'

export function Settings({ state, t, refresh }: { state: Summary; t: Strings; refresh: () => void }) {
  const [form, setForm] = useState(state.settings)
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>()
  const [busy, setBusy] = useState(false)
  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) { setForm(previous => ({ ...previous, [key]: value })) }
  async function run(action: () => Promise<string | void>) {
    setBusy(true)
    setFeedback(undefined)
    try {
      const text = await action()
      setFeedback({ text: text || t.done })
      refresh()
    } catch (error) { setFeedback({ text: messageFor(t, error), error: true }) }
    finally { setBusy(false) }
  }
  function exportFile(type: 'exportRules' | 'exportCsv' | 'backup') {
    const files = { exportRules: 'changebeacon-monitors.json', exportCsv: 'changebeacon-history.csv', backup: 'changebeacon-backup.json' }
    return run(async () => download(files[type], await send<string>({ type }), type === 'exportCsv' ? 'text/csv;charset=utf-8' : 'application/json'))
  }
  function destructive(text: string, message: Message, reset = false) {
    if (window.confirm(text)) void run(async () => {
      await send(message)
      if (reset) setForm((await send<Summary>({ type: 'state' })).settings)
    })
  }
  return <div className="stack">
    <div className="page-title"><div><h1>{t.settings}</h1><p>{t.local}</p></div></div>
    <form className="settings-grid" onSubmit={event => { event.preventDefault(); void run(() => send({ type: 'settings', settings: form })) }}>
      <section className="panel setting-card">
        <h2><Palette size={19} />{t.appearance}</h2>
        <label>{t.theme}<select aria-label={t.theme} value={form.theme} onChange={e => update('theme', e.target.value as Preferences['theme'])}>
          <option value="system">{t.system}</option><option value="light">{t.light}</option><option value="dark">{t.dark}</option></select></label>
        <label>{t.language}<select aria-label={t.language} value={form.lang} onChange={e => update('lang', e.target.value as Preferences['lang'])}>
          <option value="en" lang="en">English</option><option value="hi" lang="hi">हिन्दी</option></select></label>
        <label>{t.frequency} ({t.minutes})<input type="number" required min="1" max="10080" value={form.interval || ''}
          onChange={e => update('interval', Number(e.target.value))} /></label>
      </section>
      <section className="panel setting-card">
        <h2><Bell size={19} />{t.notifications}</h2>
        <label className="checkbox"><input type="checkbox" checked={form.notifications} onChange={e => update('notifications', e.target.checked)} />{t.enableAlerts}</label>
        <fieldset disabled={!form.notifications}><legend>{t.alertTypes}</legend>
          <div className="checkbox-grid">{EVENTS.map(event => <label key={event} className="checkbox">
            <input type="checkbox" checked={form.events.includes(event)} onChange={e => update('events', e.target.checked
              ? [...form.events, event] : form.events.filter(item => item !== event))} />{t[event]}</label>)}</div></fieldset>
      </section>
      <section className="panel setting-card">
        <h2><HardDrive size={19} />{t.storage}</h2>
        <div className="form-grid">
          <label>{t.retention}<input required type="number" min="1" max="365" value={form.retention || ''} onChange={e => update('retention', Number(e.target.value))} /></label>
          <label>{t.capacity}<input required type="number" min="1" max="20" value={form.storageMiB || ''} onChange={e => update('storageMiB', Number(e.target.value))} /></label>
        </div>
        <label>{t.usage}<meter min="0" max={state.settings.storageMiB * 1024 * 1024} value={state.usage} /></label>
        <small>{(state.usage / 1024 / 1024).toFixed(2)} / {state.settings.storageMiB} MiB</small><small>{t.historyExplanation}</small>
      </section>
      <section className="panel setting-card">
        <h2><Info size={19} />{t.about}</h2><p className="muted">{t.privacyBlurb}</p>
        <small>{t.version} {web.runtime.getManifest().version}</small>
        <div className="link-row"><a href="privacy.html" target="_blank" rel="noreferrer">{t.privacy}</a>
          <a href="terms.html" target="_blank" rel="noreferrer">{t.terms}</a><a href="#help">{t.help}</a></div>
      </section>
      <div className="settings-save"><button className="button primary" disabled={busy}>{t.saveSettings}</button>
        {feedback && <span className={feedback.error ? 'error' : 'success-text'} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</span>}</div>
    </form>
    <section className="panel setting-card">
      <h2><Database size={19} />{t.manageData}</h2>
      <div className="action-row">{(['exportRules', 'exportCsv', 'backup'] as const).map(type => <button disabled={busy} key={type}
        className="button secondary" onClick={() => void exportFile(type)}><Download size={16} />{t[type]}</button>)}
        <label className="button secondary upload"><Upload size={16} />{t.import}<input type="file" accept=".json,application/json"
          disabled={busy} aria-label={t.fileLabel} onChange={async e => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (!file) return
            await run(async () => {
              if (file.size > MAX_IMPORT) throw new Error('invalidImport')
              const text = await file.text()
              let format: unknown
              try { format = JSON.parse(text)?.format } catch { throw new Error('invalidImport') }
              if (format === 'changebeacon-backup' && !window.confirm(t.confirmImport)) return t.cancel
              const result = await send<{ added: number; skipped: number }>({ type: 'import', text })
              setForm((await send<Summary>({ type: 'state' })).settings)
              return t.importResult.replace('{added}', String(result.added)).replace('{skipped}', String(result.skipped))
            })
          }} /></label>
      </div>
      <div className="action-row danger-zone">
        <button className="button danger" disabled={busy} onClick={() => destructive(t.confirmClear, { type: 'clearHistory' })}>{t.clearHistory}</button>
        <button className="button secondary" disabled={busy} onClick={() => destructive(t.confirmDefaults, { type: 'resetSettings' }, true)}>{t.resetDefaults}</button>
        <button className="button danger" disabled={busy} onClick={() => destructive(t.confirmReset, { type: 'resetData' }, true)}>{t.resetData}</button>
      </div>
    </section>
  </div>
}
export function Help({ t }: { t: Strings }) {
  return <div className="stack"><div className="page-title"><div><h1>{t.helpTitle}</h1><p>{t.tagline}</p></div></div>
    <section className="panel setting-card guide"><h2><Globe size={19} />{t.monitors}</h2>
      <p>{t.helpAdd}</p><p>{t.helpPick}</p><p>{t.helpRules}</p><p>{t.helpLimits}</p><p>{t.helpAlerts}</p><p>{t.helpRestore}</p>
      <div className="link-row"><a href="privacy.html" target="_blank" rel="noreferrer">{t.privacy}</a><a href="terms.html" target="_blank" rel="noreferrer">{t.terms}</a></div>
    </section>
  </div>
}

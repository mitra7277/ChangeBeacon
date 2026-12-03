import { web } from '../core/web'
import { useState } from 'react'
import { Check, Crosshair, ShieldCheck } from 'lucide-react'
import { hostPattern, CATEGORIES, MODES, SCHEDULE, type Rule } from '../core/model'
import { send } from '../core/messages'
import { messageFor } from './common'
import type { Strings } from './i18n'

export async function requestAccess(url: string) {
  const origins = [hostPattern(url)]
  // Call directly from the click handler to retain the browser's user activation.
  if (!await web.permissions.request({ origins })) throw new Error('permission')
}
const lines = (value: string) => [...new Set(value.split(/\r?\n/).map(line => line.trim()).filter(Boolean))]
export function RuleForm({ initial, id, preview, t, onSave, cancel }: {
  initial: Rule; id?: string; preview?: string; t: Strings; onSave: () => void; cancel: () => void
}) {
  const [rule, setRule] = useState(initial)
  const [ignore, setIgnore] = useState(initial.ignore.join('\n'))
  const [keywords, setKeywords] = useState(initial.keywords.join('\n'))
  const [inStock, setInStock] = useState(initial.inStock.join('\n'))
  const [outStock, setOutStock] = useState(initial.outStock.join('\n'))
  const [custom, setCustom] = useState(!SCHEDULE.includes(initial.interval))
  const [target, setTarget] = useState(initial.target?.toString() ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = <K extends keyof Rule>(key: K, value: Rule[K]) => setRule(previous => ({ ...previous, [key]: value }))
  function category(value: Rule['category']) {
    let mode = rule.mode
    if (value === 'jobs' || value === 'exams') {
      mode = 'page'
      setKeywords(value === 'jobs' ? t.jobsPreset : t.examsPreset)
    }
    if (value === 'shopping') mode = 'price'
    if (value === 'availability') mode = 'stock'
    setRule(previous => ({ ...previous, category: value, mode }))
  }
  return <form className="form-stack" onSubmit={async event => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await requestAccess(rule.url)
      await send({ type: 'save', id, rule: { ...rule, ignore: lines(ignore), keywords: lines(keywords),
        inStock: lines(inStock), outStock: lines(outStock), target: rule.mode === 'price' && target !== '' ? Number(target) : null } })
      onSave()
    } catch (problem) { setError(messageFor(t, problem)) }
    finally { setBusy(false) }
  }}>
    <label>{t.title}<input autoFocus required maxLength={100} value={rule.title} onChange={e => update('title', e.target.value)} /></label>
    <label>{t.url}<input required type="url" maxLength={2048} placeholder="https://…" value={rule.url} onChange={e => update('url', e.target.value)} /></label>
    <div className="form-grid">
      <label>{t.category}<select value={rule.category} onChange={e => category(e.target.value as Rule['category'])}>
        {CATEGORIES.map(option => <option key={option} value={option}>{t[option]}</option>)}
      </select></label>
      <label>{t.mode}<select value={rule.mode} onChange={e => update('mode', e.target.value as Rule['mode'])}>
        {MODES.map(option => <option key={option} value={option}>{t[option]}</option>)}
      </select></label>
    </div>
    {(rule.category === 'jobs' || rule.category === 'exams') && <small>{rule.category === 'jobs' ? t.jobsHint : t.examsHint}</small>}
    {rule.mode !== 'page' && <label>{t.selectorLabel}<input value={rule.selector} placeholder="#notice-board"
      required={rule.mode === 'price' || rule.mode === 'section'} maxLength={500} onChange={e => update('selector', e.target.value)} /><small>{t.selectorHint}</small></label>}
    {preview && <div className="selection-preview"><Crosshair size={16} /><div><strong>{t.preview}</strong><p>{preview}</p></div></div>}
    {rule.mode === 'keyword' && <label>{t.keywordLabel}<textarea required value={keywords} onChange={e => setKeywords(e.target.value)} /><small>{t.lines}</small></label>}
    {rule.mode === 'stock' && <div className="form-grid">
      <label>{t.inStock}<textarea required value={inStock} onChange={e => setInStock(e.target.value)} /><small>{t.lines}</small></label>
      <label>{t.outStock}<textarea required value={outStock} onChange={e => setOutStock(e.target.value)} /><small>{t.lines}</small></label>
    </div>}
    {rule.mode === 'price' && <label>{t.targetLabel}<input type="number" min="0" max="1000000000000" step="any" value={target}
      onChange={e => setTarget(e.target.value)} /><small>{t.targetHint}</small></label>}
    <div className="form-grid">
      <label>{t.frequency}<select value={custom ? 'custom' : rule.interval} onChange={e => {
        setCustom(e.target.value === 'custom')
        if (e.target.value !== 'custom') update('interval', Number(e.target.value))
      }}>
        {SCHEDULE.map(option => <option key={option} value={option}>{option >= 1440 ? '24 ' + t.hours : option >= 60 ? option / 60 + ' ' + t.hours : option + ' ' + t.minutes}{option === 30 ? ' · ' + t.recommended : ''}</option>)}
        <option value="custom">{t.customInterval}</option>
      </select></label>
      {custom && <label>{t.minutes}<input required type="number" min="1" max="10080" value={rule.interval || ''} onChange={e => update('interval', Number(e.target.value))} />
        <small>{t.timeHint}</small></label>}
    </div>
    <div><label className="checkbox"><input type="checkbox" checked={rule.noiseFilter === true}
      onChange={e => update('noiseFilter', e.target.checked)} aria-describedby="noise-filter-hint" />{t.noiseFilter}</label>
      <small id="noise-filter-hint">{t.noiseFilterHint}</small></div>
    <label>{t.ignore}<textarea rows={2} value={ignore} onChange={e => setIgnore(e.target.value)} /><small>{t.ignoreHint}</small></label>
    {(rule.mode === 'section' || rule.mode === 'price') && <small>{t.pickHint}</small>}
    <p className="privacy-note"><ShieldCheck size={17} aria-hidden />{t.permitHint}</p>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dialog-actions"><button type="button" className="button secondary" onClick={cancel}>{t.cancel}</button>
      <button className="button primary" disabled={busy}><Check size={16} aria-hidden />{t.save}</button></div>
  </form>
}

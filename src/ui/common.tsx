import { useEffect, useRef, type ReactNode } from 'react'
import { X, Radio, ArrowUpRight } from 'lucide-react'
import type { History, Price, Settings } from '../core/model'
import type { Strings } from './i18n'

export function applyPreferences(settings: Settings) {
  document.documentElement.lang = settings.lang
  document.documentElement.dataset.theme = settings.theme
}
export function messageFor(t: Strings, error: unknown) {
  const key = error instanceof Error ? error.message : ''
  return Object.hasOwn(t, key) ? t[key as keyof Strings] : t.unknown
}
export function date(at: number | undefined, lang: string, timeOnly = false) {
  if (!at) return '—'
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : undefined,
      timeOnly ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }).format(at)
  } catch { return '—' }
}
export function money(price: Price | undefined, lang: string) {
  if (!price) return '—'
  const value = new Intl.NumberFormat(lang === 'hi' ? 'hi-IN' : undefined, { maximumFractionDigits: 2 }).format(price.amount)
  if (/^[A-Z]{3}$/.test(price.currency)) {
    return new Intl.NumberFormat(lang === 'hi' ? 'hi-IN' : undefined, { style: 'currency', currency: price.currency }).format(price.amount)
  }
  return price.currency + value
}
export const notice = (row: History, t: Strings) =>
  t[row.events.find(event => event !== 'change') ?? (row.kind === 'failure' ? 'failed' : row.kind)]

export function Brand() {
  return <div className="brand"><img src="icons/brand.svg" width="38" height="38" alt="" /><span>Change<span>Beacon</span></span></div>
}
export function Empty({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="empty"><div className="empty-icon"><Radio size={23} aria-hidden /></div><h3>{title}</h3>
    {description && <p>{description}</p>}{children}</div>
}
export function External({ url, label }: { url: string; label: string }) {
  return <a className="button secondary" href={url} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={15} aria-hidden /></a>
}
export function Modal({ title, t, close, children }: { title: string; t: Strings; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} aria-labelledby="modal-title" onCancel={event => { event.preventDefault(); close() }}>
    <header className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={close} aria-label={t.close}><X size={20} /></button></header>
    {children}
  </dialog>
}
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

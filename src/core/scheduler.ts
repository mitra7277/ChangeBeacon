import { web } from './web'
import { changes, observe } from './extract'
import { CheckError, errorCode, MINUTE, type History, type Monitor } from './model'
import { fetchHtml, hasAccess, siteKey } from './network'
import { monitors, persistMonitor, prune, readSettings, store } from './store'

export const ALARM = 'changebeacon-schedule'
const MAX_PARALLEL = 3
const SITE_GAP = 15_000
const TIMEOUT = 12_000
const jobs = new Map<string, AbortController>()
const sites = new Set<string>()
let ticking = false
let scheduling: Promise<void> | undefined
let maintenance = false

export async function maintain<T>(action: () => Promise<T>) {
  if (maintenance || jobs.size) throw new CheckError('busy')
  maintenance = true
  try { return await action() } finally { maintenance = false }
}
export function assertIdle(id: string) {
  if (maintenance || jobs.has(id)) throw new CheckError('busy')
}
export function backoff(failures: number, interval: number) {
  return Math.max(interval, Math.min(360, 2 ** Math.min(failures, 9))) * MINUTE
}
export async function ensureAlarm() {
  if (!scheduling) {
    scheduling = (async () => {
      const alarm = await web.alarms.get(ALARM)
      if (!alarm) await web.alarms.create(ALARM, { periodInMinutes: 1 })
    })().finally(() => { scheduling = undefined })
  }
  return scheduling
}

async function publish(row: History, monitor: Monitor) {
  const settings = await readSettings()
  const events = row.events.filter(event => settings.events.includes(event))
  if (!settings.notifications || !events.length) return
  const { strings } = await import('../ui/i18n')
  const t = strings(settings.lang)
  const event = events.find(item => item !== 'change') ?? events[0]
  try {
    await web.notifications.create('cb:' + row.id + ':' + monitor.id, {
      type: 'basic', iconUrl: web.runtime.getURL('icons/128.png'), title: monitor.rule.title,
      message: t[event]
    })
  } catch (error) { console.warn('ChangeBeacon notification unavailable', error) }
}

export async function check(id: string, manual = false) {
  if (maintenance || jobs.size >= MAX_PARALLEL || jobs.has(id)) throw new CheckError('busy')
  const controller = new AbortController()
  jobs.set(id, controller)
  let site: string | undefined
  try {
    const database = await store()
    const monitor = await database.get('monitors', id)
    if (!monitor) throw new CheckError('missing')
    if (monitor.rule.paused) throw new CheckError('paused')
    const now = Date.now()
    if (!manual && monitor.next > now) return
    if (manual && monitor.last && now - monitor.last < SITE_GAP) throw new CheckError('busy')
    const key = siteKey(monitor.rule.url)
    const metaKey = 'site:' + key
    if (sites.has(key)) throw new CheckError('busy')
    site = key
    sites.add(key)
    const hold = await database.get('meta', metaKey) ?? 0
    if (hold > now) {
      if (manual) throw new CheckError(hold - now > SITE_GAP ? 'rateLimit' : 'busy')
      await persistMonitor({ ...monitor, next: hold })
      return
    }
    let result: Monitor = { ...monitor, last: now, next: now + monitor.rule.interval * MINUTE }
    let row: History
    let problem: CheckError | undefined
    try {
      if (!await hasAccess(monitor.rule.url)) throw new CheckError('permission')
      await database.put('meta', now + SITE_GAP, metaKey)
      const timer = setTimeout(() => controller.abort(), TIMEOUT)
      try {
        const html = await fetchHtml(monitor.rule.url, controller.signal)
        const snapshot = await observe(html, monitor.rule)
        const previous = monitor.snapshot
        const events = changes(previous, snapshot, monitor.rule)
        result = { ...result, success: now, failures: 0, error: undefined, snapshot,
          original: monitor.original ?? snapshot.price,
          previousPrice: previous?.price && previous.hash !== snapshot.hash ? previous.price : monitor.previousPrice }
        row = { id: crypto.randomUUID(), monitorId: id, at: now, events, unread: !!events.length,
          kind: !previous ? 'baseline' : events.length ? 'change' : 'success',
          before: events.length ? previous : undefined,
          after: events.length || !previous ? snapshot : undefined, price: snapshot.price }
      } finally { clearTimeout(timer) }
    } catch (error) {
      problem = error instanceof CheckError ? error : new CheckError(errorCode(error))
      const failures = Math.min(99, monitor.failures + 1)
      result = { ...result, failures, error: problem.code,
        next: Math.max(now + backoff(failures, monitor.rule.interval), problem.retryAt ?? 0) }
      if (problem.retryAt) await database.put('meta', problem.retryAt, metaKey)
      row = { id: crypto.randomUUID(), monitorId: id, at: now, kind: 'failure', error: problem.code,
        events: failures === 3 ? ['failure'] : [], unread: failures === 3 }
    }
    await persistMonitor(result, row)
    await prune(await readSettings())
    if (row.events.length) await publish(row, result)
    if (manual && problem) throw problem
  } finally {
    jobs.delete(id)
    if (site) sites.delete(site)
  }
}

export async function tick() {
  if (ticking || maintenance) return
  ticking = true
  try {
    const now = Date.now()
    const selected = new Set<string>()
    const ready = (await monitors()).filter(monitor => !monitor.rule.paused && monitor.next <= now && !jobs.has(monitor.id))
    const batch = ready.sort((a, b) => a.next - b.next).filter(monitor => {
      const host = siteKey(monitor.rule.url)
      if (selected.has(host) || sites.has(host)) return false
      selected.add(host)
      return true
    }).slice(0, Math.max(0, MAX_PARALLEL - jobs.size))
    const results = await Promise.allSettled(batch.map(monitor => check(monitor.id)))
    for (const result of results) {
      if (result.status === 'rejected' && errorCode(result.reason) !== 'busy') console.warn('ChangeBeacon check', result.reason)
    }
    if (!maintenance) await prune(await readSettings(), now)
  } finally { ticking = false }
}

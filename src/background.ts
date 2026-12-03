import { web } from './core/web'
import { validateSelector } from './core/extract'
import type { Draft, Message } from './core/messages'
import { CheckError, defaults, errorCode, MAX_MONITORS, MINUTE, publicUrl, ruleSchema, settingsSchema,
  signature, type History } from './core/model'
import { hasAccess } from './core/network'
import { ALARM, check, ensureAlarm, maintain, tick } from './core/scheduler'
import { markRead, mergeImport, monitors, newMonitor, persistMonitor, prune, readHistory,
  readSettings, removeHistory, resetData, saveSettings, store } from './core/store'
import { csv, parseImport } from './core/transfer'

const dashboard = web.runtime.getURL('dashboard.html')
const popup = web.runtime.getURL('popup.html')
const badge = async () => {
  const rows = await readHistory()
  const unread = rows.filter(row => row.unread).length
  await web.action.setBadgeBackgroundColor({ color: '#5037d8' })
  await web.action.setBadgeText({ text: unread ? String(Math.min(99, unread)) + (unread > 99 ? '+' : '') : '' })
}
const report = (error: unknown) => console.warn('ChangeBeacon background', error)
async function initialize(runDue = false) {
  await ensureAlarm()
  if (runDue) await tick()
  await badge()
}
web.runtime.onInstalled.addListener(() => { void initialize(true).catch(report) })
web.runtime.onStartup.addListener(() => { void initialize(true).catch(report) })
web.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === ALARM) void tick().then(badge).catch(report)
})
web.notifications.onClicked.addListener(id => {
  const [, record, monitor] = id.split(':')
  if (!record || !monitor || !id.startsWith('cb:')) return
  void web.tabs.create({ url: dashboard + '#history=' + encodeURIComponent(monitor) + '&record=' + encodeURIComponent(record) })
    .then(() => web.notifications.clear(id)).catch(report)
})
web.tabs.onRemoved.addListener(tabId => {
  void web.storage.session.remove('pick:' + tabId).catch(report)
})
web.permissions.onRemoved.addListener(() => { void ensureAlarm().catch(report) })
void ensureAlarm().catch(report)

async function openDraft(draft: Draft, tab?: number) {
  const id = crypto.randomUUID()
  const found = await web.storage.session.get(null)
  const stale = Object.entries(found).filter(([key, entry]) => key.startsWith('draft:') && Date.now() - (entry as { at: number }).at > 30 * MINUTE)
    .map(([key]) => key)
  if (stale.length) await web.storage.session.remove(stale)
  await web.storage.session.set({ ['draft:' + id]: { draft, at: Date.now() } })
  await web.tabs.create({ url: dashboard + '#draft=' + id, ...(tab !== undefined ? { openerTabId: tab } : {}) })
}

async function onMessage(message: Message, sender: chrome.runtime.MessageSender): Promise<unknown> {
  if (sender.id !== web.runtime.id || !message || typeof message !== 'object') throw new CheckError('unknown')
  const uiOrigin = sender.url?.split(/[?#]/)[0]
  if (message.type === 'picked') {
    const tab = sender.tab?.id
    if (tab === undefined || sender.frameId !== 0 || typeof message.preview !== 'string' || typeof message.selector !== 'string' ||
        !message.selector || message.selector.length > 500) throw new CheckError('selector')
    const url = publicUrl(sender.url ?? '')
    const key = 'pick:' + tab
    const entry = (await web.storage.session.get(key))[key] as { token: string; url: string; at: number; draft?: Draft } | undefined
    if (!entry || entry.token !== message.token || entry.url !== url || Date.now() - entry.at > 10 * MINUTE) throw new CheckError('permission')
    await web.storage.session.remove(key)
    validateSelector(message.selector)
    await openDraft({ rule: { url, title: (sender.tab?.title || new URL(url).hostname).slice(0, 100),
      mode: 'section', selector: message.selector }, preview: message.preview.slice(0, 500) }, tab)
    return
  }
  if (uiOrigin !== dashboard && uiOrigin !== popup) throw new CheckError('permission')
  await ensureAlarm()
  const database = await store()
  switch (message.type) {
    case 'state': {
      const [all, rows, settings, usage] = await Promise.all([monitors(), readHistory(), readSettings(), database.get('meta', 'usage')])
      return { monitors: all.map(item => ({ ...item, snapshot: item.snapshot && { ...item.snapshot, text: '' } })),
        recent: rows.filter(row => row.events.length).slice(0, 8),
        unread: rows.filter(row => row.unread).length, changes: rows.filter(row => row.kind === 'change').length,
        usage: usage ?? 0, settings }
    }
    case 'save': return maintain(async () => {
      const parsed = ruleSchema.safeParse(message.rule)
      if (!parsed.success) throw new CheckError(parsed.error.issues.some(issue => issue.message === 'invalidUrl') ? 'invalidUrl' : 'invalidRule')
      const rule = parsed.data
      validateSelector(rule.selector)
      if (!await hasAccess(rule.url)) throw new CheckError('permission')
      if (!message.id) {
        if (await database.count('monitors') >= MAX_MONITORS) throw new CheckError('limit')
        return persistMonitor(newMonitor(rule))
      }
      const existing = await database.get('monitors', message.id)
      if (!existing) throw new CheckError('missing')
      const identical = signature(existing.rule) === signature(rule)
      const old = existing.rule.mode === 'price' && rule.mode === 'price'
        ? { ...existing.rule, target: null } : existing.rule
      const updated = old.mode === 'price' && rule.mode === 'price' ? { ...rule, target: null } : rule
      const keep = signature(old) === signature(updated)
      await persistMonitor({ ...existing, rule, next: Date.now() + MINUTE,
        snapshot: identical ? existing.snapshot : undefined, original: keep ? existing.original : undefined,
        previousPrice: keep ? existing.previousPrice : undefined,
        failures: 0, error: undefined, last: keep ? existing.last : undefined, success: keep ? existing.success : undefined })
    })
    case 'pause': return maintain(async () => {
      const item = await database.get('monitors', message.id)
      if (!item) throw new CheckError('missing')
      await persistMonitor({ ...item, rule: { ...item.rule, paused: message.paused }, next: Date.now() + MINUTE })
    })
    case 'delete': return maintain(() => removeHistory(undefined, message.id, true))
    case 'duplicate': return maintain(async () => {
      const item = await database.get('monitors', message.id)
      if (!item) throw new CheckError('missing')
      if (await database.count('monitors') >= MAX_MONITORS) throw new CheckError('limit')
      await persistMonitor(newMonitor({ ...item.rule, title: item.rule.title.slice(0, 93) + ' (copy)', paused: true }))
    })
    case 'check': return check(message.id, true)
    case 'history': return readHistory(message.id)
    case 'record': {
      const row = await database.get('history', message.id)
      if (!row) return undefined
      const { bytes: _bytes, ...history } = row
      return history satisfies History
    }
    case 'removeRecord': return removeHistory(message.id)
    case 'read': return markRead(message.id)
    case 'clearHistory': return maintain(() => removeHistory())
    case 'settings': {
      const parsed = settingsSchema.safeParse(message.settings)
      if (!parsed.success) throw new CheckError('invalidRule')
      await saveSettings(parsed.data)
      await prune(parsed.data)
      return
    }
    case 'resetSettings': {
      await saveSettings(defaults)
      await prune(defaults)
      return
    }
    case 'resetData': return maintain(async () => {
      const permissions = await web.permissions.getAll()
      if (permissions.origins?.length) await web.permissions.remove({ origins: permissions.origins })
      await resetData()
      await Promise.all([web.storage.local.clear(), web.storage.session.clear()])
      const notifications = await web.notifications.getAll()
      await Promise.all(Object.keys(notifications).filter(id => id.startsWith('cb:')).map(id => web.notifications.clear(id)))
    })
    case 'exportRules': return JSON.stringify({ format: 'changebeacon-monitors', version: 1, monitors: (await monitors()).map(item => item.rule) }, null, 2)
    case 'backup': return maintain(async () => JSON.stringify({ format: 'changebeacon-backup', version: 1,
      monitors: await monitors(), history: await readHistory(undefined, true), settings: await readSettings() }))
    case 'exportCsv': return csv(await readHistory(undefined, true), new Map((await monitors()).map(item => [item.id, item.rule.title])))
    case 'import': return maintain(async () => {
      const data = parseImport(message.text)
      const settings = await readSettings()
      const next = 'settings' in data ? data.settings : settings
      const imported = await Promise.all(data.monitors.map(async item => ({
        ...item, rule: { ...item.rule, paused: item.rule.paused || !await hasAccess(item.rule.url) }
      })))
      await saveSettings(next)
      let result
      try { result = await mergeImport(imported, data.history) } catch (error) {
        await saveSettings(settings)
        throw error
      }
      await prune(next)
      return result
    })
    case 'draft': {
      const key = 'draft:' + message.id
      const entry = (await web.storage.session.get(key))[key] as { token: string; url: string; at: number; draft?: Draft } | undefined
      await web.storage.session.remove(key)
      return entry?.draft
    }
    case 'page': {
      const url = publicUrl(message.url)
      await openDraft({ rule: { url, title: (message.title || new URL(url).hostname).slice(0, 100) } })
      return
    }
    case 'pick': {
      const tab = await web.tabs.get(message.tab)
      const url = publicUrl(tab.url ?? '')
      const key = 'pick:' + message.tab
      const token = crypto.randomUUID()
      await web.storage.session.set({ [key]: { token, url, at: Date.now() } })
      try {
        await web.scripting.executeScript({ target: { tabId: message.tab }, files: ['picker.js'] })
        if (await web.tabs.sendMessage(message.tab, { type: 'startPicker', token }) !== true) throw new CheckError('unsupported')
      } catch (error) {
        await web.storage.session.remove(key)
        console.warn('ChangeBeacon selector unavailable', error)
        throw new CheckError('unsupported')
      }
      return
    }
  }
}

web.runtime.onMessage.addListener((raw: Message, sender, reply) => {
  void onMessage(raw, sender).then(
    data => {
      reply({ ok: true, data })
      if (['check', 'read', 'clearHistory', 'removeRecord', 'delete', 'resetData', 'resetSettings', 'settings', 'import'].includes(raw.type)) void badge().catch(report)
    },
    error => { report(error); reply({ ok: false, error: errorCode(error) }) }
  )
  return true
})

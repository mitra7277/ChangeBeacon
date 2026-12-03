import { web } from './web'
import { openDB, type DBSchema } from 'idb'
import { defaults, MAX_MONITORS, MINUTE, settingsSchema, signature, type History, type Monitor, type Rule, type Settings } from './model'

type Entry = History & { bytes: number }
interface Schema extends DBSchema {
  monitors: { key: string; value: Monitor }
  history: { key: string; value: Entry; indexes: { time: number; monitor: string } }
  meta: { key: string; value: number }
}

export const db = () => openDB<Schema>('changebeacon-v1', 1, {
  upgrade(database) {
    database.createObjectStore('monitors', { keyPath: 'id' })
    const history = database.createObjectStore('history', { keyPath: 'id' })
    history.createIndex('time', 'at')
    history.createIndex('monitor', 'monitorId')
    database.createObjectStore('meta')
  }
})
let database: ReturnType<typeof db> | undefined
export const store = () => database ??= db()
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length
export const newMonitor = (rule: Rule, now = Date.now()): Monitor =>
  ({ id: crypto.randomUUID(), rule, created: now, next: now + MINUTE, failures: 0 })
export const makeEntry = (history: History): Entry => ({ ...history, bytes: bytes(history) + 64 })
export const readSettings = async (): Promise<Settings> => {
  const { settings } = await web.storage.local.get('settings')
  const parsed = settingsSchema.safeParse(settings)
  return parsed.success ? parsed.data : defaults
}
export const saveSettings = (settings: Settings) => web.storage.local.set({ settings })

export async function monitors() { return (await store()).getAll('monitors') }

export async function persistMonitor(monitor: Monitor, history?: History) {
  const tx = (await store()).transaction(['monitors', 'history', 'meta'], 'readwrite')
  await tx.objectStore('monitors').put(monitor)
  if (history) {
    const entry = makeEntry(history)
    const meta = tx.objectStore('meta')
    await tx.objectStore('history').add(entry)
    await meta.put((await meta.get('usage') ?? 0) + entry.bytes, 'usage')
  }
  await tx.done
}

export async function removeHistory(id?: string, monitorId?: string, removeMonitor = false) {
  const tx = (await store()).transaction(['history', 'monitors', 'meta'], 'readwrite')
  const history = tx.objectStore('history')
  const meta = tx.objectStore('meta')
  let used = await meta.get('usage') ?? 0
  if (id) {
    const entry = await history.get(id)
    if (entry) { await history.delete(id); used -= entry.bytes }
  } else if (monitorId) {
    for await (const row of history.index('monitor').iterate(monitorId)) {
      used -= row.value.bytes
      await row.delete()
    }
  } else {
    await history.clear()
    used = 0
  }
  if (removeMonitor && monitorId) await tx.objectStore('monitors').delete(monitorId)
  await meta.put(Math.max(used, 0), 'usage')
  await tx.done
}

export async function prune(settings: Settings, now = Date.now()) {
  const tx = (await store()).transaction(['history', 'meta'], 'readwrite')
  const history = tx.objectStore('history')
  const meta = tx.objectStore('meta')
  const cutoff = now - settings.retention * 1440 * MINUTE
  let used = await meta.get('usage') ?? 0
  let count = await history.count()
  for await (const row of history.index('time').iterate()) {
    if (row.value.at >= cutoff && used <= settings.storageMiB * 1024 * 1024 && count <= 5000) break
    used -= row.value.bytes
    count--
    await row.delete()
  }
  await meta.put(Math.max(0, used), 'usage')
  await tx.done
}

export async function readHistory(monitorId?: string, full = false) {
  const database = await store()
  const rows = monitorId
    ? await database.getAllFromIndex('history', 'monitor', monitorId)
    : await database.getAllFromIndex('history', 'time')
  return rows.sort((a, b) => b.at - a.at).map(({ bytes: _bytes, ...item }) => {
    if (full) return item
    delete item.before
    delete item.after
    return item
  })
}

export async function markRead(id?: string) {
  const tx = (await store()).transaction('history', 'readwrite')
  for await (const row of tx.store.iterate(id)) {
    if (row.value.unread) await row.update({ ...row.value, unread: false })
  }
  await tx.done
}

export async function resetData() {
  const tx = (await store()).transaction(['monitors', 'history', 'meta'], 'readwrite')
  await Promise.all([tx.objectStore('monitors').clear(), tx.objectStore('history').clear(), tx.objectStore('meta').clear()])
  await tx.done
}

export async function mergeImport(incoming: Monitor[], history: History[]) {
  const tx = (await store()).transaction(['monitors', 'history', 'meta'], 'readwrite')
  const monitorStore = tx.objectStore('monitors')
  const historyStore = tx.objectStore('history')
  const meta = tx.objectStore('meta')
  const existing = await monitorStore.getAll()
  const rules = new Set(existing.map(item => signature(item.rule)))
  const usedIds = new Set(existing.map(item => item.id))
  const map = new Map<string, string>()
  let skipped = 0
  for (const row of incoming) {
    const key = signature(row.rule)
    if (rules.has(key) || usedIds.has(row.id) || usedIds.size >= MAX_MONITORS) { skipped++; continue }
    rules.add(key)
    usedIds.add(row.id)
    map.set(row.id, row.id)
    await monitorStore.add(row)
  }
  let usage = await meta.get('usage') ?? 0
  for (const record of history) {
    if (!map.has(record.monitorId) || await historyStore.getKey(record.id)) continue
    const entry = makeEntry(record)
    await historyStore.add(entry)
    usage += entry.bytes
  }
  await meta.put(usage, 'usage')
  await tx.done
  return { added: map.size, skipped }
}

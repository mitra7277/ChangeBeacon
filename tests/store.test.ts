import 'fake-indexeddb/auto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, newRule, type History } from '../src/core/model'
import { markRead, mergeImport, newMonitor, persistMonitor, prune, readHistory, removeHistory, resetData, store } from '../src/core/store'

test('IndexedDB writes snapshots and logs together, persists, deduplicates, and enforces retention and byte limits', async () => {
  await resetData()
  const now = Date.now()
  const monitor = newMonitor({ ...newRule(30), url: 'https://example.com/results', title: 'Results' }, now)
  const history: History = { id: crypto.randomUUID(), monitorId: monitor.id, at: now - 2 * 86_400_000,
    events: ['change'], unread: true, kind: 'change', after: { text: 'Initial', hash: '0'.repeat(64) } }
  const withSnapshot = { ...monitor, snapshot: history.after }
  await persistMonitor(withSnapshot, history)
  const db = await store()
  assert.equal((await db.get('monitors', monitor.id))?.snapshot?.text, 'Initial')
  assert.equal((await readHistory(monitor.id))[0].before, undefined)
  await markRead(history.id)
  assert.equal((await readHistory(monitor.id))[0].unread, false)
  const duplicates = await mergeImport([newMonitor(monitor.rule)], [])
  assert.deepEqual(duplicates, { added: 0, skipped: 1 })
  await prune({ ...defaults, retention: 1 }, now)
  assert.equal((await readHistory()).length, 0)
  assert.equal(await db.get('meta', 'usage'), 0)
  const latest = { ...history, at: now, after: { text: '漢'.repeat(31_000), hash: '0'.repeat(64) } }
  for (let i = 0; i < 16; i++) await persistMonitor(withSnapshot, { ...latest, id: crypto.randomUUID(), at: now + i })
  await prune({ ...defaults, storageMiB: 1 })
  assert.ok((await readHistory()).length < 16)
  assert.ok((await db.get('meta', 'usage') ?? 0) <= 1024 * 1024)
  await removeHistory(undefined, monitor.id, true)
  assert.equal(await db.get('monitors', monitor.id), undefined)
  assert.equal((await readHistory()).length, 0)
  assert.equal(await db.get('meta', 'usage'), 0)
})

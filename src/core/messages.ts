import { web } from './web'
import type { History, Monitor, Rule, Settings } from './model'

export type Draft = { rule: Partial<Rule>; preview?: string }
export type Summary = { monitors: Monitor[]; recent: History[]; unread: number; changes: number; usage: number; settings: Settings }
export type Message =
  | { type: 'state' | 'exportRules' | 'backup' | 'exportCsv' | 'resetData' | 'clearHistory' | 'resetSettings' }
  | { type: 'save'; rule: Rule; id?: string }
  | { type: 'delete' | 'duplicate' | 'check' | 'history' | 'record' | 'removeRecord' | 'draft'; id: string }
  | { type: 'pause'; id: string; paused: boolean }
  | { type: 'read'; id?: string }
  | { type: 'settings'; settings: Settings }
  | { type: 'import'; text: string }
  | { type: 'pick'; tab: number }
  | { type: 'picked'; selector: string; preview: string; token: string }
  | { type: 'page'; url: string; title: string }
type Reply<T> = { ok: true; data: T } | { ok: false; error: string }
export async function send<T = void>(message: Message): Promise<T> {
  const reply = await web.runtime.sendMessage(message) as Reply<T> | undefined
  if (!reply) throw new Error('unknown')
  if (!reply.ok) throw new Error(reply.error)
  return reply.data
}

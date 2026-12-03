import { z } from 'zod'
import { validateSelector } from './extract'
import { CheckError, MAX_IMPORT, MAX_MONITORS, MINUTE, monitorSchema, recordSchema, ruleSchema, settingsSchema, type History } from './model'
import { newMonitor } from './store'

const configSchema = z.strictObject({
  format: z.literal('changebeacon-monitors'), version: z.literal(1), monitors: z.array(ruleSchema).max(MAX_MONITORS)
})
const backupSchema = z.strictObject({
  format: z.literal('changebeacon-backup'), version: z.literal(1), monitors: z.array(monitorSchema).max(MAX_MONITORS),
  history: z.array(recordSchema).max(5000), settings: settingsSchema
})

export function parseImport(data: string, now = Date.now()) {
  if (typeof data !== 'string' || new TextEncoder().encode(data).length > MAX_IMPORT) throw new CheckError('invalidImport')
  try {
    const value: unknown = JSON.parse(data)
    const rules = configSchema.safeParse(value)
    if (rules.success) {
      for (const rule of rules.data.monitors) validateSelector(rule.selector)
      return { monitors: rules.data.monitors.map(rule => newMonitor(rule, now)), history: [] }
    }
    const backup = backupSchema.parse(value)
    const ids = new Set(backup.monitors.map(item => item.id))
    const records = new Set(backup.history.map(item => item.id))
    if (ids.size !== backup.monitors.length || records.size !== backup.history.length ||
      backup.history.some(item => !ids.has(item.monitorId) || item.at > now + MINUTE)) throw new Error()
    for (const item of backup.monitors) validateSelector(item.rule.selector)
    return { ...backup, monitors: backup.monitors.map(item => ({
      ...item, next: now + MINUTE, failures: 0, error: undefined
    })) }
  } catch { throw new CheckError('invalidImport') }
}

export function csv(rows: History[], titles: Map<string, string>) {
  const field = (value: unknown) => {
    const text = String(value ?? '')
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return [
    ['Time (UTC)', 'Monitor', 'Result', 'Events', 'Before', 'After', 'Price', 'Currency', 'Error'].join(','),
    ...rows.map(row => [new Date(row.at).toISOString(), titles.get(row.monitorId), row.kind,
      row.events.join('; '), row.before?.text, row.after?.text, row.price?.amount, row.price?.currency, row.error].map(field).join(','))
  ].join('\r\n')
}

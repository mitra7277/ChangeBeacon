import { z } from 'zod'

export const MINUTE = 60_000
export const MAX_MONITORS = 200
export const MAX_TEXT = 32_000
export const MAX_IMPORT = 60 * 1024 * 1024
export const SCHEDULE = [1, 5, 15, 30, 60, 180, 360, 720, 1440]
export const MODES = ['page', 'section', 'keyword', 'price', 'stock'] as const
export const CATEGORIES = ['custom', 'jobs', 'exams', 'shopping', 'availability'] as const
export const EVENTS = ['change', 'keywordAdded', 'keywordRemoved', 'priceDrop', 'target', 'available', 'failure'] as const

export function publicUrl(raw: string): string {
  let url: URL
  try { url = new URL(raw.trim()) } catch { throw new Error('invalidUrl') }
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  const ip = /^\d+\.\d+\.\d+\.\d+$/.test(host) ? host.split('.').map(Number) : undefined
  const [a, b, c] = ip ?? []
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
    !host.includes('.') || /(?:^|\.)(?:localhost|local|internal|lan|home|onion|invalid|example)$/.test(host) ||
    host.includes(':') || (ip && (a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)))) throw new Error('invalidUrl')
  url.hostname = host
  url.hash = ''
  return url.href
}

export function hostPattern(url: string) {
  const { protocol, hostname } = new URL(publicUrl(url))
  return protocol + '//' + hostname + '/*'
}

const textItems = z.array(z.string().trim().min(1).max(160)).max(20)
const interval = z.number().int().min(1).max(10_080)
export const ruleSchema = z.strictObject({
  title: z.string().trim().min(1).max(100),
  url: z.string().max(2048).transform((value, ctx) => {
    try { return publicUrl(value) } catch {
      ctx.addIssue({ code: 'custom', message: 'invalidUrl' })
      return z.NEVER
    }
  }),
  mode: z.enum(MODES),
  category: z.enum(CATEGORIES),
  interval,
  selector: z.string().trim().max(500),
  ignore: textItems,
  noiseFilter: z.boolean().optional(),
  keywords: textItems,
  inStock: textItems,
  outStock: textItems,
  target: z.number().finite().nonnegative().max(1e12).nullable(),
  paused: z.boolean()
}).refine(rule => {
  if (['section', 'price'].includes(rule.mode) && !rule.selector) return false
  if (rule.mode === 'keyword' && !rule.keywords.length) return false
  if (rule.mode === 'stock' && (!rule.inStock.length || !rule.outStock.length)) return false
  return !/:has\s*\(/i.test(rule.selector)
}, 'invalidRule')
export type Rule = z.infer<typeof ruleSchema>

export const priceSchema = z.strictObject({ amount: z.number().finite().nonnegative().max(1e12), currency: z.string().max(8) })
export type Price = z.infer<typeof priceSchema>
export const snapshotSchema = z.strictObject({
  text: z.string().max(MAX_TEXT), hash: z.string().regex(/^[a-f0-9]{64}$/),
  price: priceSchema.optional(), keywords: textItems.optional(),
  availability: z.enum(['in', 'out', 'unknown']).optional()
})
export type Snapshot = z.infer<typeof snapshotSchema>
export const settingsSchema = z.strictObject({
  interval, theme: z.enum(['system', 'light', 'dark']), lang: z.enum(['en', 'hi']),
  notifications: z.boolean(), events: z.array(z.enum(EVENTS)).max(EVENTS.length),
  retention: z.number().int().min(1).max(365), storageMiB: z.number().int().min(1).max(20)
})
export type Settings = z.infer<typeof settingsSchema>
export const defaults: Settings = {
  interval: 30, theme: 'system', lang: 'en', notifications: true, events: [...EVENTS],
  retention: 30, storageMiB: 10
}
export const ERRORS = ['invalidUrl', 'invalidRule', 'permission', 'timeout', 'network', 'blocked', 'redirect',
  'httpError', 'unsupported', 'tooLarge', 'emptyText', 'selector', 'priceParse', 'currencyChanged',
  'limit', 'missing', 'paused', 'busy', 'rateLimit', 'invalidImport', 'storageError', 'unknown'] as const
export type Problem = typeof ERRORS[number]
export class CheckError extends Error {
  constructor(readonly code: Problem, readonly retryAt?: number) { super(code) }
}
export function errorCode(error: unknown): Problem {
  if (error instanceof CheckError) return error.code
  if (error instanceof Error && (ERRORS as readonly string[]).includes(error.message)) return error.message as Problem
  return 'unknown'
}
export const monitorSchema = z.strictObject({
  id: z.uuid(), rule: ruleSchema, created: z.number().int().nonnegative(), next: z.number().int().nonnegative(),
  last: z.number().int().nonnegative().optional(), success: z.number().int().nonnegative().optional(),
  failures: z.number().int().nonnegative().max(99), error: z.enum(ERRORS).optional(),
  snapshot: snapshotSchema.optional(), original: priceSchema.optional(), previousPrice: priceSchema.optional()
})
export type Monitor = z.infer<typeof monitorSchema>
export const recordSchema = z.strictObject({
  id: z.uuid(), monitorId: z.uuid(), at: z.number().int().nonnegative(),
  kind: z.enum(['baseline', 'success', 'change', 'failure']),
  events: z.array(z.enum(EVENTS)).max(EVENTS.length), unread: z.boolean(),
  before: snapshotSchema.optional(), after: snapshotSchema.optional(),
  price: priceSchema.optional(), error: z.enum(ERRORS).optional()
})
export type History = z.infer<typeof recordSchema>

export function newRule(intervalMinutes: number): Rule {
  return { title: '', url: '', mode: 'page', category: 'custom', interval: intervalMinutes,
    selector: '', ignore: [], keywords: [], inStock: ['In Stock', 'Available'],
    outStock: ['Out of Stock', 'Sold Out', 'Coming Soon', 'Unavailable'], target: null, paused: false }
}

export function signature(rule: Rule) {
  return JSON.stringify([rule.url, rule.mode, rule.selector, rule.noiseFilter === true,
    ...[rule.keywords, rule.ignore, rule.inStock, rule.outStock].map(items => [...new Set(items.map(item => item.toLowerCase()))].sort()),
    rule.mode === 'price' ? rule.target : null])
}

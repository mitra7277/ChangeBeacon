import { parseDocument } from 'htmlparser2'
import { selectAll, selectOne } from 'css-select'
import { hasChildren, isTag, isText, type AnyNode } from 'domhandler'
import { CheckError, MAX_TEXT, type History, type Price, type Rule, type Snapshot } from './model'

const skipped = new Set(['head', 'script', 'style', 'template', 'noscript', 'svg', 'canvas', 'iframe'])
const blocks = new Set(['address', 'article', 'aside', 'blockquote', 'br', 'dd', 'div', 'dl', 'dt', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table',
  'tbody', 'td', 'th', 'tr', 'ul'])
export const normalize = (text: string) => text.normalize('NFC').replace(/[\s\u200B\uFEFF]+/gu, ' ').trim()

export function validateSelector(selector: string) {
  if (!selector) return
  try {
    if (/:has\s*\(/i.test(selector)) throw new Error()
    selectAll(selector, parseDocument('<body><main></main></body>'), { cacheResults: false })
  } catch { throw new CheckError('selector') }
}

const noiseMarker = /^(?:ad|ads|adsbygoogle|advert|advertisement|ad[-_](?:slot|banner|container|unit|wrapper|rotation)(?:[-_].+)?|(?:rotating[-_])?promo(?:tional)?[-_](?:banner|carousel|rotation|strip|slot)(?:[-_].+)?|sponsored[-_](?:banner|slot))$/i

export function extractText(html: string, selector: string, noiseFilter = false): string {
  const doc = parseDocument(html)
  const root = selector ? (() => {
    try { return selectOne(selector, doc) } catch { throw new CheckError('selector') }
  })() : selectOne('body', doc) ?? doc
  if (!root) throw new CheckError('selector')
  if (!selector && selectOne('form input[type=password]', doc) && !selectOne('main, article', doc)) throw new CheckError('blocked')
  if (selectOne('#challenge-form, #cf-challenge-running', doc)) throw new CheckError('blocked')
  const stack: (AnyNode | string)[] = [root]
  const parts: string[] = []
  while (stack.length) {
    const node = stack.pop()!
    if (typeof node === 'string') { parts.push(node); continue }
    if (isText(node)) { parts.push(node.data); continue }
    const tag = isTag(node) ? node.name : ''
    if (isTag(node) && (skipped.has(tag) || 'hidden' in node.attribs ||
      /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(node.attribs.style ?? ''))) continue
    if (noiseFilter && node !== root && isTag(node)) {
      const attrs = node.attribs
      const markers = [attrs.id, attrs.class].filter(Boolean).join(' ').split(/\s+/)
      if ('data-ad-slot' in attrs || 'data-ad-unit' in attrs || 'data-promo-rotation' in attrs ||
        /^(?:advertisement|advertising|sponsored content)$/i.test(attrs['aria-label']?.trim() ?? '') ||
        markers.some(marker => noiseMarker.test(marker))) {
        parts.push(' ')
        continue
      }
    }
    if (blocks.has(tag)) { parts.push(' '); stack.push(' ') }
    if (hasChildren(node)) {
      for (let index = node.children.length - 1; index >= 0; index--) stack.push(node.children[index])
    }
  }
  const text = normalize(parts.join(''))
  if (!text && !selector) throw new CheckError('emptyText')
  return text
}

const currencyMap: Record<string, string> = {
  '₹': 'INR', 'RS.': 'INR', RS: 'INR', '€': 'EUR', '£': 'GBP', '$': '$',
  'US$': 'USD', 'CA$': 'CAD', 'C$': 'CAD', 'AU$': 'AUD', 'A$': 'AUD', '¥': '¥', '￥': '¥',
  'R$': 'BRL', '₽': 'RUB', '₩': 'KRW', 'د.إ': 'AED'
}
const currencyToken = /(?:US\$|CA\$|C\$|AU\$|A\$|R\$|[₹€£$¥￥₽₩]|د\.إ|\b(?:USD|EUR|GBP|INR|CAD|AUD|NZD|JPY|CNY|CHF|BRL|RUB|KRW|AED|Rs\.?)\b)/i
export function parsePrice(input: string): Price {
  const text = normalize(input)
  const currency = text.match(currencyToken)?.[0].toUpperCase() ?? ''
  const numbers = text.match(/\d+(?:(?:[., '’])\d+)*/g) ?? []
  if (numbers.length !== 1 || /[-−]\s*(?:[^\d\s]{1,5}\s*)?\d/.test(text) ||
      /\d\s*%|\b(?:million|billion|lakh|crore)\b/i.test(text)) throw new CheckError('priceParse')
  const compact = numbers[0].replace(/[ '’]/g, '')
  const separator = Math.max(compact.lastIndexOf('.'), compact.lastIndexOf(','))
  const tail = compact.length - separator - 1
  const decimal = separator >= 0 && tail <= 2
  const integer = decimal ? compact.slice(0, separator) : compact
  if (!/^\d+$|^\d{1,3}(?:[,\.]\d{3})+$|^\d{1,2}(?:,\d{2})+,\d{3}$/.test(integer)) throw new CheckError('priceParse')
  const amount = Number(integer.replace(/[,.]/g, '') + (decimal ? '.' + compact.slice(separator + 1) : ''))
  if (!Number.isFinite(amount) || amount > 1e12) throw new CheckError('priceParse')
  return { amount, currency: currencyMap[currency] ?? currency }
}

export async function hash(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function observe(html: string, rule: Rule): Promise<Snapshot> {
  let text = extractText(html, rule.mode === 'page' ? '' : rule.selector, rule.noiseFilter)
  for (const pattern of rule.ignore) {
    const literal = pattern.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&')
    text = text.replace(new RegExp(literal, 'giu'), '')
  }
  text = normalize(text)
  if (!text && rule.mode === 'price') throw new CheckError('priceParse')
  if (text.length > MAX_TEXT) throw new CheckError('tooLarge')
  const lower = text.toLowerCase()
  const matches = (items: string[]) => items.filter(item => lower.includes(item.toLowerCase()))
  if (rule.mode === 'price') {
    const price = parsePrice(text)
    return { text, price, hash: await hash(JSON.stringify(price)) }
  }
  if (rule.mode === 'keyword') {
    const keywords = matches(rule.keywords)
    return { text, keywords, hash: await hash(JSON.stringify(keywords)) }
  }
  if (rule.mode === 'stock') {
    const availability = matches(rule.outStock).length ? 'out' : matches(rule.inStock).length ? 'in' : 'unknown'
    return { text, availability, hash: await hash(availability) }
  }
  return { text, hash: await hash(text) }
}

export function changes(before: Snapshot | undefined, after: Snapshot, rule: Rule): History['events'] {
  const events: History['events'] = []
  if (before?.price && after.price && before.price.currency !== after.price.currency) throw new CheckError('currencyChanged')
  if (after.price && rule.target !== null && after.price.amount <= rule.target &&
      (!before?.price || before.price.amount > rule.target)) events.push('target')
  if (!before || before.hash === after.hash) return events
  events.push('change')
  if (after.keywords?.some(word => !before.keywords?.includes(word))) events.push('keywordAdded')
  if (before.keywords?.some(word => !after.keywords?.includes(word))) events.push('keywordRemoved')
  if (before.price && after.price && after.price.amount < before.price.amount) events.push('priceDrop')
  if (after.availability === 'in' && before.availability !== 'in') events.push('available')
  return events
}

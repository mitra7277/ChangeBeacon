import { web } from './web'
import { CheckError, hostPattern, MINUTE, publicUrl } from './model'

const MAX_BYTES = 2 * 1024 * 1024
export async function fetchHtml(url: string, signal: AbortSignal, fetcher = fetch) {
  publicUrl(url)
  let response: Response
  try {
    response = await fetcher(url, {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'manual',
      cache: 'no-store', signal, headers: { Accept: 'text/html,application/xhtml+xml' }
    })
  } catch {
    throw new CheckError(signal.aborted ? 'timeout' : 'network')
  }
  if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) throw new CheckError('redirect')
  if (response.status === 429 || response.status === 503) {
    const header = response.headers.get('retry-after') ?? ''
    const until = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header)
    const retryAt = Math.min(Date.now() + 7 * 1440 * MINUTE, Math.max(Date.now() + 5 * MINUTE, until || 0))
    throw new CheckError('rateLimit', retryAt)
  }
  if ([401, 403, 407, 451].includes(response.status)) throw new CheckError('blocked')
  if (!response.ok) throw new CheckError('httpError')
  const type = response.headers.get('content-type') ?? ''
  if (!/^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(type)) throw new CheckError('unsupported')
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel()
    throw new CheckError('tooLarge')
  }
  const reader = response.body?.getReader()
  if (!reader) throw new CheckError('emptyText')
  const charset = type.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] ?? 'utf-8'
  let decoder: TextDecoder
  try { decoder = new TextDecoder(charset) } catch { decoder = new TextDecoder() }
  let size = 0
  let html = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return html + decoder.decode()
      size += value.byteLength
      if (size > MAX_BYTES) throw new CheckError('tooLarge')
      html += decoder.decode(value, { stream: true })
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined)
    if (error instanceof CheckError) throw error
    throw new CheckError(signal.aborted ? 'timeout' : 'network')
  } finally {
    reader.releaseLock()
  }
}

export const siteKey = (url: string) => new URL(url).hostname.replace(/\.$/, '')
export const hasAccess = (url: string) => web.permissions.contains({ origins: [hostPattern(url)] })

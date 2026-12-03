import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changes, extractText, observe, parsePrice, validateSelector } from '../src/core/extract'
import { hostPattern, newRule, publicUrl, ruleSchema } from '../src/core/model'
import { fetchHtml } from '../src/core/network'
import { csv, parseImport } from '../src/core/transfer'
import { backoff } from '../src/core/scheduler'

const rule = { ...newRule(30), url: 'https://example.com/jobs', title: 'Jobs' }
test('canonical public targets and port-free scoped permission', () => {
  assert.equal(publicUrl(' https://Example.COM:8443/jobs#today '), 'https://example.com:8443/jobs')
  assert.equal(hostPattern('https://example.com:8443/jobs'), 'https://example.com/*')
  for (const bad of ['file:///tmp/test', 'javascript:alert(1)', 'http://127.1/', 'https://0x7f000001/',
    'http://192.168.1.9/', 'http://10.0.0.1/', 'http://[::1]/', 'http://intranet/', 'http://client.local/',
    'https://name:password@example.com/', 'http://169.254.169.254/', 'https://localhost./']) {
    assert.throws(() => publicUrl(bad), /invalidUrl/)
  }
})
test('inert text parser strips scripts, styles and hidden content and handles malformed markup', () => {
  const html = '<body><main><p> New <em>results</em><p>July 12<script>throw 1</script><style>x{}</style><div hidden>Hidden</div>'
  assert.equal(extractText(html, 'main'), 'New results July 12')
  assert.throws(() => extractText(html, '.missing'), /selector/)
  assert.throws(() => extractText('<body><form><input type=password></form></body>', ''), /blocked/)
  assert.throws(() => validateSelector('main:has(div)'), /selector/)
  assert.throws(() => validateSelector('main['), /selector/)
})
test('normalization, literal ignored rules and stable hashes', async () => {
  const ignored = { ...rule, ignore: ['[today]', 'a.b'] }
  const one = await observe('<p>Open [today] a.b   tomorrow</p>', ignored)
  const two = await observe('<div>Open <strong> tomorrow </strong></div>', ignored)
  assert.equal(one.hash, two.hash)
  assert.deepEqual(changes(one, two, ignored), [])
  const three = await observe('<p>Closed today</p>', ignored)
  assert.deepEqual(changes(two, three, ignored), ['change'])
  const section = { ...ignored, mode: 'section' as const, selector: '#section' }
  const filled = await observe('<p id=section>Existing</p>', section)
  const emptied = await observe('<p id=section></p>', section)
  assert.deepEqual(changes(filled, emptied, section), ['change'])
})
test('keywords report appearance and disappearance only for monitored terms', async () => {
  const config = { ...rule, mode: 'keyword' as const, keywords: ['admit card', 'result'] }
  const before = await observe('<p>Admit card ready</p>', config)
  const same = await observe('<p>Admit card delayed</p>', config)
  const after = await observe('<p>RESULT posted</p>', config)
  assert.deepEqual(changes(before, same, config), [])
  assert.deepEqual(changes(same, after, config), ['change', 'keywordAdded', 'keywordRemoved'])
})
test('price formats, initial target, crossings, ambiguous prices and currency changes', async () => {
  assert.deepEqual(parsePrice('₹1,23,456.78'), { amount: 123456.78, currency: 'INR' })
  assert.deepEqual(parsePrice('1.234,50 €'), { amount: 1234.5, currency: 'EUR' })
  assert.deepEqual(parsePrice('USD 1,234.50'), { amount: 1234.5, currency: 'USD' })
  assert.deepEqual(parsePrice("CHF 1’234.50"), { amount: 1234.5, currency: 'CHF' })
  assert.throws(() => parsePrice('$20 or $19'), /priceParse/)
  assert.throws(() => parsePrice('− ₹500'), /priceParse/)
  const config = { ...rule, mode: 'price' as const, selector: '#price', target: 25 }
  const original = await observe('<b id="price">USD 40</b>', config)
  const sale = await observe('<b id="price">USD 24</b>', config)
  const euro = await observe('<b id="price">EUR 24</b>', config)
  assert.deepEqual(changes(original, sale, config), ['target', 'change', 'priceDrop'])
  assert.deepEqual(changes(undefined, sale, config), ['target'])
  assert.deepEqual(changes(sale, sale, config), [])
  assert.throws(() => changes(sale, euro, config), /currencyChanged/)
})
test('availability applies negative matches first and detects transitions', async () => {
  const config = { ...rule, mode: 'stock' as const, selector: '#stock' }
  const out = await observe('<p id="stock">Out of stock</p>', config)
  const available = await observe('<p id="stock">In stock</p>', config)
  assert.equal(out.availability, 'out')
  assert.deepEqual(changes(out, available, config), ['change', 'available'])
  assert.deepEqual(changes(available, available, config), [])
})
test('fetch settings omit credentials and stop redirects, unsupported content and large responses', async () => {
  const signal = new AbortController().signal
  const fetcher = (async (_: unknown, options: RequestInit) => {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.referrerPolicy, 'no-referrer')
    return new Response('<p>ok</p>', { headers: { 'content-type': 'text/html' } })
  }) as typeof fetch
  assert.equal(await fetchHtml(rule.url, signal, fetcher), '<p>ok</p>')
  const fake = (response: Response) => (async () => response) as typeof fetch
  await assert.rejects(fetchHtml(rule.url, signal, fake(Response.redirect('https://other.example.com/'))), /redirect/)
  await assert.rejects(fetchHtml(rule.url, signal, fake(new Response('x', { status: 401 }))), /blocked/)
  await assert.rejects(fetchHtml(rule.url, signal, fake(new Response('x', { status: 429, headers: { 'retry-after': '840' } }))), /rateLimit/)
  await assert.rejects(fetchHtml(rule.url, signal, fake(new Response('x', { headers: { 'content-type': 'application/json' } }))), /unsupported/)
  const huge = new Response('x'.repeat(2 * 1024 * 1024 + 1), { headers: { 'content-type': 'text/html' } })
  await assert.rejects(fetchHtml(rule.url, signal, fake(huge)), /tooLarge/)
})
test('network failures and timeout are distinct; retry is bounded', async () => {
  const fail = (async () => { throw new TypeError() }) as typeof fetch
  await assert.rejects(fetchHtml(rule.url, new AbortController().signal, fail), /network/)
  await assert.rejects(fetchHtml(rule.url, AbortSignal.abort(), fail), /timeout/)
  assert.equal(backoff(1, 30), 30 * 60_000)
  assert.equal(backoff(100, 1), 360 * 60_000)
})
test('strict import limits and formula-safe CSV output', () => {
  const format = 'changebeacon-monitors'
  const pack = (value: unknown) => JSON.stringify({ format, version: 1, monitors: [value] })
  assert.equal(parseImport(pack(rule), 10).monitors[0].next, 60010)
  assert.throws(() => parseImport(pack({ ...rule, interval: 0 })), /invalidImport/)
  assert.throws(() => parseImport(pack({ ...rule, url: 'http://10.0.0.1/' })), /invalidImport/)
  assert.throws(() => parseImport(pack({ ...rule, extra: 'value' })), /invalidImport/)
  assert.throws(() => parseImport(pack({ ...rule, mode: 'price', selector: 'p:has(span)' })), /invalidImport/)
  assert.equal(ruleSchema.safeParse({ ...rule, mode: 'keyword', keywords: [] }).success, false)
  const report = csv([{ id: 'test', monitorId: 'm', kind: 'success', at: 0, events: [], unread: false }],
    new Map([['m', '=1+2']]))
  assert.match(report, /"'=1\+2"/)
})

test('opt-in noise filtering ignores marked ad rotations while preserving real changes and legacy rules', async () => {
  const page = (headline: string, ad: string) => '<main><h1>' + headline +
    '</h1><div class="ad-slot sidebar">' + ad + '</div><aside data-promo-rotation>' + ad +
    '</aside><p class="product-description">Promotional pricing details</p></main>'
  const legacy = ruleSchema.parse(rule)
  const filtered = { ...legacy, noiseFilter: true }
  const before = await observe(page('Results on Monday', 'First promotion'), filtered)
  const rotated = await observe(page('Results on Monday', 'Second promotion'), filtered)
  assert.equal(before.text, 'Results on Monday Promotional pricing details')
  assert.deepEqual(changes(before, rotated, filtered), [])
  assert.deepEqual(changes(rotated, await observe(page('Results on Tuesday', 'Third promotion'), filtered), filtered), ['change'])
  assert.notEqual((await observe(page('Results on Monday', 'First promotion'), legacy)).hash,
    (await observe(page('Results on Monday', 'Second promotion'), legacy)).hash)
  assert.equal(extractText('<div class="promo-banner">Selected price $15</div>', '.promo-banner', true), 'Selected price $15')
})

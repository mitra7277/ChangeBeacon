import { test, expect, chromium, type BrowserContext, type Page } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { AddressInfo } from 'node:net'
import type { Rule } from '../src/core/model'
import type { Message, Summary } from '../src/core/messages'

const domains = ['careers', 'results', 'retail', 'inventory', 'manual', 'slow', 'denied']
function fixture() {
  let updated = false
  let activity = 0
  let externalRequest = 0
  const requests: { host: string; cookie?: string; referer?: string }[] = []
  const server = createServer((request, response) => {
    const host = request.headers.host?.split(':')[0] ?? ''
    if (request.url === '/unexpected.png') { externalRequest++; response.writeHead(204).end(); return }
    if (request.url === '/favicon.ico') { response.writeHead(204).end(); return }
    if (host === 'slow.cb.test') return
    if (host === 'manual.cb.test') activity++
    requests.push({ host, cookie: request.headers.cookie, referer: request.headers.referer })
    const headlines: Record<string, string> = {
      careers: updated ? 'Open recruitment for programme assistants. Applications close 20 December.' : 'Open recruitment for research assistants. Applications close 12 December.',
      results: updated ? 'Semester results are available. Counselling starts 15 December.' : 'Admit card for the winter examination is ready.',
      retail: updated ? 'INR 7,490.00' : 'INR 8,990.00',
      inventory: updated ? 'In stock' : 'Out of stock',
      manual: 'Controlled manual check',
      denied: 'Site access test'
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=UTF-8', 'set-cookie': 'test=fixture; Path=/' })
    response.end('<!doctype html><title>ChangeBeacon test fixture</title><main><h1>Test fixture</h1><section id="watch">' +
      (headlines[host.split('.')[0]] ?? 'Baseline') + '</section><script>window.testFixture = 1</script>' +
      '<div hidden><img src="/unexpected.png"></div></main>')
  })
  return { server, requests, get activity() { return activity }, get external() { return externalRequest }, update() { updated = true } }
}

function listen(server: Server) {
  return new Promise<number>(resolve => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))
}
const build = resolve('dist', process.env.CB_BROWSER_TARGET ?? 'chrome')
const native = process.env.CB_NATIVE_PERMISSIONS === '1'
const command = promisify(execFile)
async function testExtension(root: string) {
  if (native) return build
  // Browser permission prompts are OS chrome and have no portable headless DOM.
  // Scope a copy of the build to the fixture hosts for unattended runs.
  const extension = join(root, 'extension')
  await cp(build, extension, { recursive: true })
  const path = join(extension, 'manifest.json')
  const manifest = JSON.parse(await readFile(path, 'utf8'))
  manifest.host_permissions = domains.filter(host => host !== 'denied').map(host => 'http://' + host + '.cb.test/*')
  await writeFile(path, JSON.stringify(manifest))
  return extension
}
function launch(profile: string, extension: string) {
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium', executablePath: process.env.CB_CHROMIUM_PATH, headless: !native,
    viewport: { width: 1280, height: 800 },
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--no-sandbox', '--no-proxy-server', '--window-size=1440,960', '--window-position=0,0',
      '--host-resolver-rules=MAP *.cb.test 127.0.0.1',
      '--disable-extensions-except=' + extension, '--load-extension=' + extension]
  })
}
async function discover(context: BrowserContext) {
  const worker = context.serviceWorkers().find(target => target.url().endsWith('/background.js')) ??
    await context.waitForEvent('serviceworker', { predicate: target => target.url().endsWith('/background.js'), timeout: 15_000 })
  return { worker, base: worker.url().replace(/\/background\.js$/, ''), id: new URL(worker.url()).hostname }
}
async function api<T>(page: Page, message: Message) {
  return page.evaluate(async input => chrome.runtime.sendMessage(input), message) as Promise<{ ok: boolean; data: T; error?: string }>
}
async function folder() { return mkdtemp(join(tmpdir(), 'changebeacon-test-')) }
async function grant(page: Page, domains: string[], allow = true) {
  if (!native) return
  await page.bringToFront()
  const pending = page.evaluate(origins => chrome.permissions.request({ origins }),
    domains.map(host => 'http://' + host + '.cb.test/*'))
  await new Promise(resolve => setTimeout(resolve, 1200))
  const input = process.env.CB_XDOTOOL ?? 'xdotool'
  // Chromium's permission dialog initially focuses Deny.
  await command(input, ['key', ...(allow ? ['Tab'] : []), 'Return'])
  expect(await pending).toBe(allow)
}
function makeRule(title: string, url: string, fields: Partial<Rule> = {}): Rule {
  return { title, url, interval: 30, mode: 'section', category: 'custom', keywords: [], ignore: [],
    inStock: ['In stock', 'Available'], outStock: ['Out of stock', 'Sold out'], target: null,
    paused: false, selector: '#watch', ...fields }
}
async function addWithForm(page: Page, title: string, url: string) {
  await page.getByRole('button', { name: 'Add monitor' }).first().click()
  await page.getByLabel('Monitor name').fill(title)
  await page.getByLabel('Public page URL').fill(url)
  await page.getByRole('button', { name: 'Save monitor' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}
async function monitorMenu(page: Page, title: string, action: string) {
  await page.getByLabel('More actions · ' + title).click()
  await page.getByRole('button', { name: action, exact: true }).click()
}
test('real extension rules, selector, locale and theme, checks, history, exports and restart recovery', async () => {
  test.setTimeout(165_000)
  const data = fixture()
  const port = await listen(data.server)
  const url = (name: string) => 'http://' + name + '.cb.test:' + port + '/'
  const root = await folder()
  const profile = join(root, 'profile')
  const extension = await testExtension(root)
  let context = await launch(profile, extension)
  const screenshot = process.env.CB_SCREENSHOTS === '1'
  const art = resolve('docs/store')
  if (screenshot) await mkdir(art, { recursive: true })
  try {
    let { worker, base } = await discover(context)
    const page = await context.newPage()
    page.setDefaultTimeout(10_000)
    const exceptions: string[] = []
    page.on('pageerror', error => exceptions.push(error.message))
    await page.goto(base + '/dashboard.html')
    await expect(page.getByRole('heading', { name: 'Monitoring overview' })).toBeVisible()
    await grant(page, domains.filter(host => host !== 'denied'))
    for (const [host, title, fields] of [
      ['careers', 'Government recruitment notices', { category: 'jobs' }],
      ['results', 'University exam results', { category: 'exams', mode: 'keyword', keywords: ['Admit card', 'Results'] }],
      ['retail', 'Studio headphones', { category: 'shopping', mode: 'price', target: 8000 }],
      ['inventory', 'Trail shoes availability', { category: 'availability', mode: 'stock' }]
    ] as const) {
      const seed = makeRule(title, url(host), { ...fields } as Partial<Rule>)
      expect(await api(page, { type: 'save', rule: seed })).toMatchObject({ ok: true })
    }
    await addWithForm(page, 'Research bulletin', url('manual'))
    await monitorMenu(page, 'Research bulletin', 'Check now')
    await expect(page.getByText('Check complete')).toBeVisible()
    expect(data.activity).toBe(1)
    await monitorMenu(page, 'Research bulletin', 'Edit')
    await page.getByLabel('Monitor name').fill('Research grants bulletin')
    await page.getByRole('button', { name: 'Save monitor' }).click()
    await expect(page.getByRole('link', { name: 'Research grants bulletin' })).toBeVisible()
    await monitorMenu(page, 'Research grants bulletin', 'Duplicate')
    await expect(page.getByRole('link', { name: 'Research grants bulletin (copy)' })).toBeVisible()
    await monitorMenu(page, 'Research grants bulletin (copy)', 'Resume')
    await expect(page.getByRole('row').filter({ hasText: '(copy)' }).getByText('Active', { exact: true })).toBeVisible()
    await monitorMenu(page, 'Research grants bulletin (copy)', 'Pause')
    await expect(page.getByRole('row').filter({ hasText: '(copy)' }).getByText('Paused', { exact: true })).toBeVisible()
    page.once('dialog', dialog => void dialog.accept())
    await monitorMenu(page, 'Research grants bulletin (copy)', 'Delete')
    await expect(page.getByRole('link', { name: 'Research grants bulletin (copy)' })).toBeHidden()
    await page.getByRole('searchbox').fill('Studio')
    await expect(page.getByRole('row', { name: /studio headphones/i })).toBeVisible()
    await expect(page.getByRole('row', { name: /government recruitment/i })).toBeHidden()
    await page.getByRole('searchbox').clear()
    expect((await api(page, { type: 'save', rule: makeRule('Denied', url('denied')) })).error).toBe('permission')
    const checkHosts = ['careers', 'results', 'retail', 'inventory']
    // Let the browser wake the worker, without calling the scheduling function from the test.
    await worker.evaluate(async () => {
      await chrome.alarms.create('changebeacon-schedule', { when: Date.now() + 61_000, periodInMinutes: 1 })
    })
    await expect.poll(async () => (await api<Summary>(page, { type: 'state' })).data.monitors
      .filter(row => !!row.snapshot).length, { timeout: 75_000 }).toBeGreaterThanOrEqual(4)
    for (const host of checkHosts) {
      const response = await api<Summary>(page, { type: 'state' })
      const item = response.data.monitors.find(entry => entry.rule.url === url(host))!
      if (!item.snapshot) expect((await api(page, { type: 'check', id: item.id })).ok).toBe(true)
    }
    await expect.poll(async () => (await api<Summary>(page, { type: 'state' })).data.monitors
      .filter(row => !!row.snapshot).length).toBe(5)
    expect(data.requests.every(request => !request.cookie && !request.referer)).toBe(true)
    expect(data.external).toBe(0)
    data.update()
    // The site cooldown and browser start-up rules still apply to these manual checks.
    await new Promise(resolve => setTimeout(resolve, 15_100))
    const ids = new Map((await api<Summary>(page, { type: 'state' })).data.monitors.map(item => [new URL(item.rule.url).hostname, item.id]))
    for (const host of checkHosts) {
      const changed = await api(page, { type: 'check', id: ids.get(host + '.cb.test')! })
      expect(changed, host).toMatchObject({ ok: true })
    }
    const changed = (await api<Summary>(page, { type: 'state' })).data
    expect(changed.unread).toBe(4)
    expect(changed.recent.flatMap(record => record.events)).toEqual(expect.arrayContaining(
      ['change', 'target', 'priceDrop', 'available', 'keywordAdded', 'keywordRemoved']))
    const notificationKeys = await worker.evaluate(async () => Object.keys(await chrome.notifications.getAll()))
    expect(notificationKeys).toHaveLength(4)
    expect((await api(page, { type: 'check', id: ids.get('retail.cb.test')! })).error).toBe('busy')
    if (screenshot) {
      await page.reload()
      await page.getByRole('link', { name: 'Studio headphones' }).waitFor()
      await page.screenshot({ path: join(art, '01-dashboard.png') })
    }
    await page.getByRole('link', { name: 'Government recruitment notices' }).click()
    await page.getByRole('button', { name: /content changed/i }).click()
    const comparison = page.locator('.detail-panel').filter({ has: page.getByRole('heading', { name: 'Content comparison' }) })
    await expect(comparison.locator('.comparison-summary')).toContainText(/added.*removed/)
    await expect(comparison.getByText(/Open recruitment for research assistants/)).toBeHidden()
    await expect(comparison.locator('del').first()).toBeVisible()
    await expect(comparison.locator('ins').first()).toBeVisible()
    await comparison.getByText('Show Full Snapshot', { exact: true }).click()
    await expect(comparison.getByText(/Open recruitment for research assistants/)).toBeVisible()
    await comparison.getByText('Show Full Snapshot', { exact: true }).click()
    await expect(comparison.getByText(/Open recruitment for research assistants/)).toBeHidden()
    await page.getByRole('link', { name: 'Monitors', exact: true }).click()
    await page.getByRole('link', { name: 'Studio headphones' }).click()
    await expect(page.getByRole('heading', { name: 'Price history' })).toBeVisible()
    await expect(page.getByText('₹7,490.00').first()).toBeVisible()
    await page.getByRole('button', { name: /target price reached/i }).click()
    await expect(page.getByRole('heading', { name: 'Content comparison' })).toBeVisible()
    await expect(page.locator('del')).toHaveText(/8,990/)
    await expect(page.locator('ins')).toHaveText(/7,490/)
    if (screenshot) {
      await page.screenshot({ path: join(art, '02-price-history.png') })
      const popup = await context.newPage()
      await popup.setViewportSize({ width: 380, height: 452 })
      await popup.goto(base + '/popup.html')
      await expect(popup.getByRole('button', { name: 'Monitor current page' })).toBeVisible()
      await expect(popup.getByRole('button', { name: /studio headphones/i })).toBeVisible()
      await popup.screenshot({ path: join(art, '05-popup-reference.png') })
      await popup.close()
    }
    await page.getByRole('link', { name: 'Settings', exact: true }).first().click()
    await page.getByLabel('Theme', { exact: true }).selectOption('dark')
    await page.getByLabel('Language').selectOption('hi')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
    await expect(page.getByRole('heading', { name: 'सेटिंग्स' })).toBeVisible()
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'मॉनिटर नियम निर्यात करें (JSON)' }).click()
    ])
    expect(download.suggestedFilename()).toBe('changebeacon-monitors.json')
    const text = (await api<string>(page, { type: 'exportRules' })).data
    expect((await api(page, { type: 'import', text })).data).toEqual({ added: 0, skipped: 5 })
    expect((await api(page, { type: 'import', text: '{"version":1,"monitors":[false]}' })).error).toBe('invalidImport')
    if (screenshot) await page.screenshot({ path: join(art, '03-settings-hindi.png') })
    const website = await context.newPage()
    website.setDefaultTimeout(10_000)
    await website.goto(url('careers'))
    expect((await page.evaluate(async hostname => {
      const [tab] = await chrome.tabs.query({ url: 'http://' + hostname + '/*' })
      return chrome.runtime.sendMessage({ type: 'pick', tab: tab?.id })
    }, 'careers.cb.test')).ok).toBe(true)
    await website.getByRole('heading', { name: 'Test fixture' }).press('Escape')
    const panel = website.locator('html > div').last()
    await expect(panel).toHaveCount(0)
    expect((await page.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ url: 'http://careers.cb.test/*' })
      return chrome.runtime.sendMessage({ type: 'pick', tab: tab?.id })
    })).ok).toBe(true)
    await website.locator('#watch').click()
    await expect.poll(() => website.evaluate(() => document.querySelectorAll('html > div').length)).toBe(1)
    // Picker intentionally uses a closed shadow root. Keyboard interaction follows its focus management.
    const draftPage = context.waitForEvent('page', { timeout: 10_000 })
    await website.keyboard.press('Enter')
    const draft = await draftPage
    await expect(draft.getByLabel('CSS सिलेक्टर')).toHaveValue('#watch')
    await expect(draft.getByText(/Open recruitment for programme assistants/)).toBeVisible()
    if (screenshot) await draft.screenshot({ path: join(art, '04-element-monitor.png') })
    const retailId = ids.get('retail.cb.test')!
    await expect.poll(async () => (await api(page, { type: 'check', id: retailId })).ok, { timeout: 18_000 }).toBe(true)
    const deduplicated = (await api<Summary>(page, { type: 'state' })).data
    expect(deduplicated.changes).toBe(4)
    expect(deduplicated.recent.filter(row => row.monitorId === retailId)).toHaveLength(1)
    const cdp = await context.newCDPSession(page)
    await cdp.send('ServiceWorker.enable')
    await cdp.send('ServiceWorker.stopAllWorkers')
    expect((await api<Summary>(page, { type: 'state' })).data.monitors).toHaveLength(5)
    await worker.evaluate(() => chrome.alarms.clear('changebeacon-schedule'))
    await context.close()
    context = await launch(profile, extension)
    ;({ worker, base } = await discover(context))
    const restarted = await context.newPage()
    await restarted.goto(base + '/dashboard.html')
    await expect(restarted.getByRole('heading', { name: 'मॉनिटरिंग का सारांश' })).toBeVisible()
    expect((await api<Summary>(restarted, { type: 'state' })).data.monitors).toHaveLength(5)
    expect((await worker.evaluate(() => chrome.alarms.getAll())).filter(alarm => alarm.name === 'changebeacon-schedule')).toHaveLength(1)
    expect(exceptions).toEqual([])
  } finally {
    await context.close()
    data.server.closeAllConnections()
    await new Promise<void>(resolve => data.server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})

test('request timeouts and lost origin permission are stored as visible errors', async () => {
  const data = fixture()
  const port = await listen(data.server)
  const root = await folder()
  const profile = join(root, 'profile')
  const extension = await testExtension(root)
  const context = await launch(profile, extension)
  try {
    const { base } = await discover(context)
    const page = await context.newPage()
    await page.goto(base + '/dashboard.html')
    const slowRule = makeRule('slow', 'http://slow.cb.test:' + port)
    const deniedRule = makeRule('denied', 'http://denied.cb.test:' + port)
    await grant(page, ['slow'])
    expect(await api(page, { type: 'save', rule: slowRule })).toMatchObject({ ok: true })
    await grant(page, ['denied'], false)
    expect(await api(page, { type: 'save', rule: deniedRule })).toMatchObject({ ok: false, error: 'permission' })
    if (native) {
      await grant(page, ['denied'])
      expect(await api(page, { type: 'save', rule: deniedRule })).toMatchObject({ ok: true })
      expect(await page.evaluate(() => chrome.permissions.remove({ origins: ['http://denied.cb.test/*'] }))).toBe(true)
    } else {
      const text = JSON.stringify({ format: 'changebeacon-monitors', version: 1, monitors: [deniedRule] })
      expect(await api(page, { type: 'import', text })).toMatchObject({ ok: true })
      const state = (await api<Summary>(page, { type: 'state' })).data
      const item = state.monitors.find(monitor => monitor.rule.title === 'denied')!
      expect(item.rule.paused).toBe(true)
      expect(await api(page, { type: 'pause', id: item.id, paused: false })).toMatchObject({ ok: true })
    }
    const data = (await api<Summary>(page, { type: 'state' })).data
    const slow = data.monitors.find(item => item.rule.title === 'slow')!
    const denied = data.monitors.find(item => item.rule.title === 'denied')!
    expect((await api(page, { type: 'check', id: denied.id })).error).toBe('permission')
    expect((await api(page, { type: 'check', id: slow.id })).error).toBe('timeout')
    const refreshed = (await api<Summary>(page, { type: 'state' })).data
    expect(refreshed.monitors.map(item => item.error).sort()).toEqual(['permission', 'timeout'])
  } finally {
    await context.close()
    data.server.closeAllConnections()
    await new Promise<void>(resolve => data.server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})

test('noise filter can be enabled on a saved monitor without losing its identity', async () => {
  const server = createServer((_, response) => {
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end('<main>Stable article <aside data-ad-slot="home">Rotating ad offer</aside></main>')
  })
  const port = await listen(server)
  const root = await folder()
  const context = await launch(join(root, 'profile'), await testExtension(root))
  try {
    const { base } = await discover(context)
    const page = await context.newPage()
    await page.goto(base + '/dashboard.html')
    await grant(page, ['manual'])
    await addWithForm(page, 'Existing page', 'http://manual.cb.test:' + port)
    const initial = (await api<Summary>(page, { type: 'state' })).data.monitors[0]
    expect(initial.rule.noiseFilter).toBeFalsy()
    await monitorMenu(page, 'Existing page', 'Edit')
    await page.getByRole('checkbox', { name: 'Ignore ads and rotating promotions' }).check()
    await expect(page.getByText('30 Minutes · Recommended')).toBeAttached()
    await page.getByRole('button', { name: 'Save monitor' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    const edited = (await api<Summary>(page, { type: 'state' })).data.monitors[0]
    expect(edited.id).toBe(initial.id)
    expect(edited.rule.noiseFilter).toBe(true)
    await monitorMenu(page, 'Existing page', 'Check now')
    await expect(page.getByText('Check complete')).toBeVisible()
    await page.getByRole('link', { name: 'Existing page' }).click()
    await page.getByRole('button', { name: /baseline saved/i }).click()
    await page.getByText('Show Full Snapshot', { exact: true }).click()
    await expect(page.getByText('Stable article', { exact: true })).toBeVisible()
    await expect(page.getByText('Rotating ad offer')).toHaveCount(0)
  } finally {
    await context.close()
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})

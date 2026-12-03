import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { resolve } from 'node:path'

const driver = process.env.CB_GECKODRIVER_URL ?? 'http://127.0.0.1:4444'
const archive = resolve(process.env.CB_FIREFOX_ZIP ?? 'release/ChangeBeacon-firefox.zip')
const binary = process.env.CB_FIREFOX_PATH
const origin = 'http://firefox.cb.test/*'
const id = 'changebeacon-v1@local-addon.invalid'
const uuid = 'd63a2af8-fc3b-4432-8eae-5ea2a3625927'
const requests = []
const site = createServer((request, response) => {
  requests.push({ cookie: request.headers.cookie, referrer: request.headers.referer })
  response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><main id="watch">Firefox smoke fixture</main>')
})
await new Promise(ready => site.listen(0, '127.0.0.1', ready))
let session
async function command(method, path, body) {
  const response = await fetch(driver + (session ? '/session/' + session : '') + path, {
    method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000)
  })
  const { value } = await response.json()
  if (!response.ok) throw new Error(JSON.stringify(value))
  return value
}
const execute = (script, args = [], async = false) =>
  command('POST', '/execute/' + (async ? 'async' : 'sync'), { script, args })

try {
  const launched = await command('POST', '/session', { capabilities: { alwaysMatch: {
    browserName: 'firefox',
    'moz:firefoxOptions': {
      ...(binary ? { binary } : {}), args: ['-headless', '--remote-allow-system-access'],
      prefs: {
        'extensions.webextensions.uuids': JSON.stringify({ [id]: uuid }),
        'network.dns.localDomains': 'firefox.cb.test',
        'network.proxy.type': 0
      }
    }
  } } })
  session = launched.sessionId
  await command('POST', '/moz/addon/install', { path: archive, temporary: true })
  await command('POST', '/moz/context', { context: 'chrome' })
  // Grant the fixture origin through Firefox's permission storage in the temporary test profile.
  const granted = await execute(`
    const finish = arguments[arguments.length - 1]
    const { ExtensionParent } = ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs')
    const { ExtensionPermissions } = ChromeUtils.importESModule('resource://gre/modules/ExtensionPermissions.sys.mjs')
    const extension = ExtensionParent.GlobalManager.getExtension(arguments[0])
    ExtensionPermissions.add(extension.id, { origins: [arguments[1]], permissions: [] }, extension)
      .then(() => finish(true), () => finish(false))
  `, [id, origin], true)
  assert.equal(granted, true)
  await command('POST', '/moz/context', { context: 'content' })
  await command('POST', '/url', { url: 'moz-extension://' + uuid + '/dashboard.html' })
  const rule = { title: 'Firefox fixture', url: 'http://firefox.cb.test:' + site.address().port + '/',
    mode: 'section', category: 'custom', selector: '#watch', interval: 1, paused: false, target: null,
    keywords: [], ignore: [], inStock: [], outStock: [] }
  const result = await execute(`
    const finish = arguments[arguments.length - 1]
    const rule = arguments[0]
    async function run() {
      const saved = await browser.runtime.sendMessage({ type: 'save', rule })
      const { data } = await browser.runtime.sendMessage({ type: 'state' })
      const id = data.monitors[0]?.id
      const checked = id && await browser.runtime.sendMessage({ type: 'check', id })
      const logs = id && await browser.runtime.sendMessage({ type: 'history', id })
      const alarms = await browser.alarms.getAll()
      return { saved, checked, logs, alarms }
    }
    run().then(finish, error => finish({ error: String(error) }))
  `, [rule], true)
  assert.equal(result.saved?.ok, true)
  assert.equal(result.checked?.ok, true)
  assert.equal(result.logs?.data[0]?.kind, 'baseline')
  assert.equal(result.alarms.filter(alarm => alarm.name === 'changebeacon-schedule').length, 1)
  assert.equal(await execute('return document.querySelector("h1")?.textContent'), 'Monitoring overview')
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0], { cookie: undefined, referrer: undefined })
  console.log('PASS Firefox ' + launched.capabilities.browserVersion + ' package, dashboard, host access, baseline, history and alarm registration')
} finally {
  if (session) await command('DELETE', '').catch(() => undefined)
  site.closeAllConnections()
  await new Promise(done => site.close(done))
}

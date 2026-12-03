import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { dependencyNotices } from './notices.mjs'

const supported = ['chrome', 'edge', 'firefox']
const target = process.argv.slice(2).find(arg => !arg.startsWith('--'))
if (target && !supported.includes(target)) throw new Error('Expected chrome, edge or firefox')
const watch = process.argv.includes('--watch')
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const notices = await dependencyNotices()

for (const browser of target ? [target] : supported) {
  const outDir = resolve('dist', browser)
  const firefox = browser === 'firefox'
  const match = firefox ? 'firefox140' : 'chrome120'
  const icons = Object.fromEntries([16, 32, 48, 128].map(size => [String(size), 'icons/' + size + '.png']))
  const manifest = {
    manifest_version: 3, name: '__MSG_name__', description: '__MSG_description__', version, default_locale: 'en',
    icons, action: { default_title: 'ChangeBeacon', default_popup: 'popup.html', default_icon: icons },
    permissions: ['alarms', 'notifications', 'storage', 'activeTab', 'scripting'],
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    background: firefox ? { scripts: ['background.js'] } : { service_worker: 'background.js' },
    content_security_policy: { extension_pages: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src https: http:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'" },
    ...(firefox ? {
      browser_specific_settings: { gecko: { id: 'changebeacon-v1@local-addon.invalid', strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] } }, gecko_android: { strict_min_version: '142.0' } }
    } : { minimum_chrome_version: '120' })
  }
  await build({
    configFile: false, base: './', plugins: [react(), tailwind()],
    build: { outDir, emptyOutDir: true, target: match, minify: !firefox, watch: watch ? {} : null,
      rollupOptions: { input: { dashboard: resolve('dashboard.html'), popup: resolve('popup.html') } } }
  })
  await mkdir(outDir, { recursive: true })
  await writeFile(resolve(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  await writeFile(resolve(outDir, 'THIRD_PARTY_NOTICES.txt'), notices)
  for (const file of ['background', 'picker']) {
    await build({
      configFile: false, publicDir: false,
      build: { outDir, emptyOutDir: false, target: match, minify: !firefox, watch: watch ? {} : null,
        lib: { entry: resolve('src', file + '.ts'), name: 'ChangeBeacon', formats: ['iife'], fileName: () => file + '.js' } }
    })
  }
}

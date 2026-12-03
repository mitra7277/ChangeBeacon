import { zipSync } from 'fflate'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'

const destination = resolve(process.env.CHANGEBEACON_OUTPUT ?? 'release')
await mkdir(destination, { recursive: true })
const date = new Date(2026, 11, 3)
async function collect(root, path = '') {
  const entries = await readdir(join(root, path), { withFileTypes: true })
  return (await Promise.all(entries.sort((a, b) => a.name.localeCompare(b.name, 'en')).map(entry => {
    const file = path ? path + '/' + entry.name : entry.name
    return entry.isDirectory() ? collect(root, file) : [file]
  }))).flat()
}
async function archive(name, entries) {
  const file = join(destination, name)
  const contents = Object.fromEntries(await Promise.all(entries.map(async ({ source, name: filename }) =>
    [filename, [await readFile(source), { mtime: date }]])))
  const archive = zipSync(contents, { level: 9 })
  await writeFile(file, archive)
  return createHash('sha256').update(archive).digest('hex') + '  ' + name
}

const hashes = []
for (const target of ['edge', 'chrome', 'firefox']) {
  const root = join('dist', target)
  const paths = await collect(root)
  const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))
  const required = ['manifest.json', 'dashboard.html', 'popup.html', 'picker.js', 'privacy.html', 'terms.html',
    ...Object.values(manifest.icons), ...(manifest.background.scripts ?? [manifest.background.service_worker])]
  if (manifest.manifest_version !== 3 || required.some(file => !paths.includes(file))) {
    throw new Error('Invalid ' + target + ' package')
  }
  hashes.push(await archive('ChangeBeacon-' + target + '.zip', paths.map(name => ({ source: join(root, name), name }))))
}
const roots = ['src', 'public', 'scripts', 'tests', 'docs']
const rootFiles = (await readdir('.')).filter(file => /(?:\.md|\.html)$/.test(file))
const projectFiles = [...rootFiles, 'package.json', 'package-lock.json', 'tsconfig.json', 'eslint.config.mjs', 'playwright.config.ts', '.gitignore',
  ...(await Promise.all(roots.map(root => collect('.', root)))).flat()].sort()
hashes.push(await archive('ChangeBeacon-source.zip', projectFiles.map(name => ({ source: name, name }))))
const artFiles = await collect('docs/store')
hashes.push(await archive('ChangeBeacon-store-assets.zip', artFiles.map(name => ({ source: join('docs/store', name), name }))))
await writeFile(join(destination, 'SHA256SUMS.txt'), hashes.join('\n') + '\n')
console.log(hashes.join('\n'))

import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

export async function dependencyNotices() {
  const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
  const sections = ['ChangeBeacon third-party notices']
  for (const [path, pkg] of Object.entries(lock.packages)) {
    if (!path || (pkg.dev && path !== 'node_modules/tailwindcss')) continue
    const names = (await readdir(path)).filter(file => /^(license|licence|notice|copying)([._-].*)?$/i.test(file)).sort()
    const sources = await Promise.all(names.map(file => readFile(join(path, file), 'utf8')))
    sections.push(path.replace(/^node_modules\//, '') + ' ' + pkg.version + ' (' + (pkg.license ?? 'see dependency') + ')',
      ...sources.map(text => text.trim()))
  }
  return sections.join('\n\n') + '\n'
}

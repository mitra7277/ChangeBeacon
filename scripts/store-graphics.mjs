import { chromium } from '@playwright/test'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const destination = resolve('docs/store')
await mkdir(destination, { recursive: true })
const logo = 'data:image/svg+xml;base64,' + (await readFile('public/icons/brand.svg')).toString('base64')
const browser = await chromium.launch({ channel: 'chromium' })
try {
  for (const [width, height, name] of [[440, 280, 'promo-small.png'], [1400, 560, 'promo-large.png'], [300, 300, 'edge-logo.png']]) {
    const page = await browser.newPage({ viewport: { width, height } })
    const square = width === height
    const compact = width === 440
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;height:100vh;overflow:hidden;background:linear-gradient(125deg,#16112f,#44308b);
      color:#fff;font-family:Arial,sans-serif;display:grid;place-items:center}.layout{display:flex;align-items:center;position:relative;z-index:2;gap:44px}
      h1{letter-spacing:-.055em;margin:0;font-size:86px}h1 b{color:#c0acff}p{font-size:30px;color:#ded5ff;margin:12px 0 0}
      img{height:168px;width:168px;filter:drop-shadow(0 10px 32px #0c0828aa)}.radar{position:absolute;width:840px;height:840px;right:-140px;top:-150px}
      .radar i{position:absolute;inset:8%;border-radius:50%;border:1px solid #a085ec6f}.radar i:nth-child(2){inset:18%}.radar i:nth-child(3){inset:28%}.radar i:nth-child(4){inset:38%}
      .radar::before,.radar::after{content:"";position:absolute;top:50%;left:3%;right:3%;height:1px;background:#a085ec55}.radar::after{transform:rotate(90deg)}
      .radar b,.radar em{position:absolute;border-radius:50%;width:13px;height:13px;background:#86f5f4;box-shadow:0 0 29px #86f5f4;top:33%;left:38%}
      .radar em{width:8px;height:8px;top:62%;left:70%}
      .compact .layout{gap:10px;flex-direction:column;text-align:center}.compact img{width:75px;height:75px}.compact h1{font-size:42px}.compact p{font-size:16px;margin-top:6px}
      .compact .radar{width:480px;height:480px;right:-210px;top:-96px} .square img{height:254px;width:254px;filter:none}.square .radar{display:none}
    </style></head><body class="${square ? 'square' : compact ? 'compact' : ''}">
      <div class="radar"><i></i><i></i><i></i><i></i><b></b><em></em></div><div class="layout">
        <img src="${logo}" alt="">${square ? '' : "<div><h1>Change<b>Beacon</b></h1><p>Watch the web, so you don't have to.</p></div>"}</div>
    </body></html>`)
    await page.screenshot({ path: resolve(destination, name) })
    await page.close()
  }
} finally { await browser.close() }

import { web } from './core/web'
type PickerState = { close?: () => void }
const context = globalThis as typeof globalThis & { changeBeaconPicker?: PickerState }

function selectorFor(element: Element): string {
  const chain: string[] = []
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (node.id) {
      const candidate = '#' + CSS.escape(node.id)
      if (document.querySelectorAll(candidate).length === 1) return [candidate, ...chain].join(' > ')
    }
    const name = node.localName
    const parent: Element | null = node.parentElement
    const siblings = parent ? [...parent.children].filter(child => child.localName === name) : []
    chain.unshift(CSS.escape(name) + (siblings.length > 1 ? ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')' : ''))
    const candidate = chain.join(' > ')
    if (document.querySelectorAll(candidate).length === 1) return candidate
  }
  return chain.join(' > ')
}

function startPicker(token: string, hindi: boolean) {
  const state = context.changeBeaconPicker!
  state.close?.()
  const label = (en: string, hi: string) => hindi ? hi : en
  const host = document.createElement('div')
  const shadow = host.attachShadow({ mode: 'closed' })
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`
    :host{all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;color:#edf0ff;font:14px/1.5 system-ui}
    .outline{position:fixed;outline:2px solid #43dafa;background:#43dafa30;pointer-events:none}
    section{position:fixed;right:16px;bottom:16px;width:min(430px,calc(100vw - 32px));box-sizing:border-box;
      padding:16px 20px;border-radius:16px;background:#1c1641;border:1px solid #8574f5;box-shadow:0 10px 40px #10102855;pointer-events:none}
    strong{font-size:16px} p{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}
    button{background:#6b50f2;color:white;border:0;border-radius:8px;padding:8px 12px;font:inherit;margin-right:8px;cursor:pointer;pointer-events:auto}
    button:disabled{opacity:.5} button:focus-visible{outline:2px solid #55ddff;outline-offset:3px}
  `)
  shadow.adoptedStyleSheets = [sheet]
  const outline = document.createElement('div')
  outline.className = 'outline'
  outline.hidden = true
  const panel = document.createElement('section')
  panel.setAttribute('role', 'region')
  panel.setAttribute('aria-label', 'ChangeBeacon')
  const title = document.createElement('strong')
  title.textContent = label('ChangeBeacon element picker', 'ChangeBeacon एलिमेंट चयन')
  const help = document.createElement('p')
  help.textContent = label('Click a page element or focus it and press Enter. Press Escape to exit.', 'पेज के किसी एलिमेंट पर क्लिक करें या उस पर फ़ोकस करके Enter दबाएँ। बाहर निकलने के लिए Escape दबाएँ।')
  const preview = document.createElement('p')
  preview.setAttribute('role', 'status')
  const save = document.createElement('button')
  save.textContent = label('Use this element', 'यह एलिमेंट चुनें')
  save.disabled = true
  const cancel = document.createElement('button')
  cancel.textContent = label('Cancel', 'रद्द करें')
  panel.append(title, help, preview, save, cancel)
  shadow.append(outline, panel)
  document.documentElement.append(host)
  let chosen: Element | undefined
  let hovered: Element | undefined
  const listeners = new AbortController()
  const options = { capture: true, signal: listeners.signal }
  const close = () => {
    listeners.abort()
    host.remove()
    delete state.close
  }
  state.close = close
  const timer = setTimeout(close, 10 * 60_000)
  listeners.signal.addEventListener('abort', () => clearTimeout(timer))
  const elementOf = (event: Event) => event.target instanceof Element && event.target !== host ? event.target : undefined
  function paint(element?: Element) {
    outline.hidden = !element?.isConnected
    if (!element?.isConnected) return
    const rect = element.getBoundingClientRect()
    Object.assign(outline.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' })
  }
  function content(element: Element) {
    if (element.matches('input, textarea, select, [contenteditable]')) return ''
    return (element instanceof HTMLElement ? element.innerText : element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 240)
  }
  function choose(event: Event, element: Element) {
    event.preventDefault()
    event.stopImmediatePropagation()
    chosen = element
    preview.textContent = content(element) || label('This element has no visible text.', 'इस एलिमेंट में दिखने वाला टेक्स्ट नहीं है।')
    save.disabled = !content(element)
    paint(element)
    if (!save.disabled) save.focus()
  }
  window.addEventListener('pointerover', event => {
    hovered = elementOf(event)
    paint(hovered ?? chosen)
  }, options)
  window.addEventListener('scroll', () => paint(hovered ?? chosen), options)
  window.addEventListener('click', event => {
    const element = elementOf(event)
    if (element) choose(event, element)
  }, options)
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close() }
    const element = elementOf(event)
    if (event.key === 'Enter' && element && element !== document.body) choose(event, element)
  }, options)
  cancel.addEventListener('click', close)
  save.addEventListener('click', () => {
    if (!chosen?.isConnected) return
    save.disabled = true
    void web.runtime.sendMessage({ type: 'picked', token, selector: selectorFor(chosen), preview: content(chosen) })
      .then((reply: { ok: boolean }) => {
        if (!reply?.ok) throw new Error()
        close()
      }).catch(() => {
        preview.textContent = label('Selection could not be saved. Reopen the picker and try again.', 'चयन सहेजा नहीं जा सका। चयनकर्ता दोबारा खोलें।')
      })
  })
}

if (!context.changeBeaconPicker) {
  context.changeBeaconPicker = {}
  web.runtime.onMessage.addListener((message: { type: string; token: string }, sender, reply) => {
    if (sender.id === web.runtime.id && message.type === 'startPicker') {
      void web.storage.local.get('settings').then(({ settings }) => {
        startPicker(message.token, (settings as { lang?: string } | undefined)?.lang === 'hi')
        reply(true)
      }).catch(() => reply(false))
      return true
    }
    return false
  })
}

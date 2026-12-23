import { Terminal } from './v/xterm.mjs'
import { FitAddon } from './v/fit.mjs'
import { WebLinksAddon } from './v/links.mjs'
import { h, link, toast, dialog, field } from './lib.js'
import { tr } from './i18n.js'
import { termTheme, onColors } from './colors.js'

// Senza HTTPS il browser non offre navigator.clipboard: si copia alla vecchia maniera
async function copy(text) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text)
  const a = h('textarea', { value: text, class: 'sr' })
  document.body.append(a); a.select()
  const ok = document.execCommand('copy'); a.remove()
  if (!ok) throw new Error()
}
async function clip() {
  if (navigator.clipboard?.readText) return navigator.clipboard.readText()
  const a = h('textarea', { rows: 5 })
  return await dialog({ title: tr('Incolla'), yes: tr('Invia al terminale') }, field(tr('Tieni premuto qui e scegli Incolla'), a), () => a.value) || ''
}
const touch = matchMedia('(pointer: coarse)').matches

export function termView(session, tab, settings) {
  const x = new Terminal({ fontSize: settings.fontSize, fontFamily: 'ui-monospace, "Cascadia Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace', theme: termTheme(), scrollback: 5000, cursorBlink: true })
  const fit = new FitAddon(); x.loadAddon(fit); x.loadAddon(new WebLinksAddon())
  const screen = h('div', { class: 'screen' }), note = h('div', { class: 'note', hidden: true })
  let id = tab.termId, ctrl = false, busy = false, sent = ''
  // Gli incolla lunghi partono a pezzi, senza tagliare a metà emoji e simili
  const input = d => {
    if (!id) return
    for (let i = 0; i < d.length;) {
      let n = Math.min(d.length, i + 32768)
      if (n < d.length && /[\uD800-\uDBFF]/.test(d[n - 1])) n--
      link.call('input', id, d.slice(i, n)).catch(e => toast(e.message)); i = n
    }
  }
  const type = d => {
    if (ctrl && d.length === 1) { d = String.fromCharCode(d.toUpperCase().charCodeAt(0) & 31); setCtrl(false) }
    input(d)
  }
  x.onData(type)
  const offColors = onColors(t => { x.options.theme = t })
  x.attachCustomKeyEventHandler(e => {
    // Ctrl+V e Ctrl+Maiusc+V: ci pensa il browser, così arriva l'incolla e non il carattere ^V
    if (e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'v') return false
    if (e.type !== 'keydown' || !e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'c' || !(e.shiftKey || x.getSelection())) return true
    // Ctrl+C con testo selezionato copia; senza selezione arriva al server
    if (x.getSelection()) { copy(x.getSelection()).catch(() => toast(tr('Il browser non permette di copiare'))); x.clearSelection(); x.focus() }
    e.preventDefault(); return false
  })
  const bCtrl = h('button', { onclick: () => setCtrl(!ctrl) }, 'Ctrl')
  const setCtrl = v => { ctrl = v; bCtrl.setAttribute('aria-pressed', v); x.focus() }
  const key = (label, seq, name) => h('button', { 'aria-label': name || label, onpointerdown: e => e.preventDefault(), onclick: () => { input(typeof seq === 'function' ? seq() : seq); x.focus() } }, label)
  const arrow = c => () => (x.modes.applicationCursorKeysMode ? '\x1bO' : '\x1b[') + c
  const keys = touch && h('div', { class: 'keys' },
    // Due righe da sei, con le frecce come su una tastiera: tutto visibile senza scorrere
    key('Esc', '\x1b'), key('Tab', '\t'), bCtrl, key('/', '/'), key('↑', arrow('A'), tr('Su')),
    h('button', { onclick: () => clip().then(t => { if (t) x.paste(t); x.focus() }).catch(() => toast(tr('Il browser non permette di incollare da qui'))) }, tr('Incolla')),
    key('|', '|'), key('~', '~'), key('-', '-'), key('←', arrow('D'), tr('Sinistra')), key('↓', arrow('B'), tr('Giù')), key('→', arrow('C'), tr('Destra')))
  const el = h('div', { class: 'view term' }, screen, note, keys)

  const resize = () => {
    if (!el.offsetWidth || !x.element) return
    fit.fit()
    const now = x.cols + 'x' + x.rows
    if (id && now !== sent) { sent = now; link.call('resize', id, x.cols, x.rows).catch(() => { sent = '' }) }
  }
  new ResizeObserver(resize).observe(screen)
  const say = (text, again) => { note.hidden = !text; note.replaceChildren(text || '', again ? h('button', { class: 'primary', onclick: start }, tr('Ricollega')) : '') }

  async function start() {
    if (busy) return
    busy = true; say(tr('Mi collego a {0}…', session.host))
    try {
      resize()
      if (!id) id = tab.termId = await link.call('openTerm', session.id, x.cols, x.rows)
      const a = await link.call('attach', id)
      x.reset(); x.write(a.text); sent = ''; say(''); resize()
      if (el.offsetWidth) x.focus()
    } catch (e) { id = tab.termId = null; say(e.message, true) } finally { busy = false }
  }
  return {
    el,
    show() { if (!x.element) { x.open(screen); start() } else resize(); x.focus() },
    out: d => x.write(d),
    end() { id = tab.termId = null; say(tr('Sessione terminata.'), true) },
    up() { if (x.element && id) start() },
    font(n) { x.options.fontSize = n; resize() },
    close() { if (id) link.call('closeTerm', id).catch(() => {}); offColors(); x.dispose() },
  }
}

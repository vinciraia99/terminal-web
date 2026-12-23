// Pezzi comuni: elementi, finestre di dialogo, collegamento al server
import { tr, trServer, LOCALE } from './i18n.js'

export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'class') e.className = v
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  e.append(...kids.flat(Infinity).filter(k => k != null && k !== false))
  return e
}
const ICONS = {
  term: 'M4 5h16v14H4zM7.5 9.5l3 2.5-3 2.5M12.5 15h4', files: 'M3 6.5h6l2 2.5h10v9.5H3z', dash: 'M3 13h4l3-7 4 12 3-5h4', edit: 'M4 20l1-4L16.5 4.5l3 3L8 19z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  exit: 'M10 4H5v16h5M9.5 12H20M16 8l4 4-4 4', file: 'M6 3h8l4 4v14H6zM14 3v4h4', up: 'M12 19V5M6 11l6-6 6 6', reload: 'M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5', folderAdd: 'M3 6.5h6l2 2.5h10v9.5H3zM12 11.5v5M9.5 14h5', upload: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v5h16v-5', eye: 'M2.5 12C5 7.5 8.5 6 12 6s7 1.5 9.5 6c-2.5 4.5-6 6-9.5 6s-7-1.5-9.5-6zM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', cross: 'M6 6l12 12M18 6L6 18', next: 'M9 5l7 7-7 7', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  palette: 'M12 3a9 9 0 1 0 0 18c1.6 0 2.2-1 1.8-2.2-.5-1.5.4-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10M7 12h.01M9.5 7.5h.01M14.5 7.5h.01M17.5 11h.01', lock: 'M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2',
}
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path')
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p)
  return s
}
// Preferenze di questo browser: non arrivano al server
export const local = {
  get(k, def) { try { return JSON.parse(localStorage.getItem('term_' + k)) ?? def } catch { return def } },
  set(k, v) { try { localStorage.setItem('term_' + k, JSON.stringify(v)) } catch {} },
}
export const post = async (name, body, method = 'POST') => {
  const r = await fetch('api/' + name, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  const j = await r.json().catch(() => ({ error: tr('Il server non risponde') }))
  if (j.error) throw new Error(trServer(j.error))
  return j
}
export function toast(text, bad = true) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, text)
  document.body.append(t); setTimeout(() => t.remove(), 6000)
}
// Dialogo: risolve con ciò che ritorna submit, oppure null se annullato
export function dialog({ title, yes = 'OK', no = tr('Annulla'), danger, extra, className }, content, submit = () => true) {
  return new Promise(ok => {
    const err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: danger ? 'danger' : 'primary' }, !danger && icon('check'), yes)
    let result = null
    const d = h('dialog', { class: className, onclose: () => { d.remove(); ok(result) } },
      h('form', { onsubmit: async e => {
        e.preventDefault(); go.disabled = true; err.textContent = ''
        try { result = await submit() ?? true; d.close() } catch (x) { err.textContent = x.message } finally { go.disabled = false }
      } }, h('h2', {}, title), content || '', err, h('div', { class: 'row end' }, extra && extra(() => d.close()), h('button', { type: 'button', onclick: () => d.close() }, icon('cross'), no), go)))
    document.body.append(d); d.showModal()
  })
}
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint))
export const confirmBox = (title, text, yes, danger = true) => dialog({ title, yes, danger }, text && h('p', { class: 'pre' }, text))
export const promptBox = (title, label, value = '') => { const i = h('input', { value, required: true }); setTimeout(() => i.select()); return dialog({ title }, field(label, i), () => i.value.trim()) }

export const size = n => { if (n < 1024) return Math.round(n) + ' B'; const u = ['KB', 'MB', 'GB', 'TB']; let i = -1; do { n /= 1024; i++ } while (n >= 1024 && i < 3); return n.toLocaleString(LOCALE, { maximumFractionDigits: n < 10 ? 1 : 0 }) + ' ' + u[i] }

export const link = {
  ws: null, n: 0, wait: new Map(), on: {}, stop: false,
  open() {
    const ws = this.ws = new WebSocket(new URL('ws', location.href).href.replace(/^http/, 'ws'))
    ws.onopen = () => { this.tries = 0; this.on.up?.() }
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data)
      if (m.i) { const w = this.wait.get(m.i); this.wait.delete(m.i); if (w) m.e ? w[1](new Error(trServer(m.e))) : w[0](m.r) }
      else this.on[m.t]?.(m)
    }
    ws.onclose = e => {
      for (const [, no] of this.wait.values()) no(new Error(tr('Collegamento interrotto')))
      this.wait.clear()
      if (this.stop) return
      this.on.down?.(e.code)
    }
  },
  call(m, ...a) {
    if (this.ws?.readyState !== 1) return Promise.reject(new Error(tr('Collegamento interrotto: sto riprovando')))
    return new Promise((ok, no) => { const i = ++this.n; this.wait.set(i, [ok, no]); this.ws.send(JSON.stringify({ i, m, a })) })
  },
  answer(id, v) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'answer', id, v })) },
}

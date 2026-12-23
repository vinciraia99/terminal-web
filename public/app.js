import { h, post, toast, dialog, field, confirmBox, link, local, icon } from './lib.js'
import { termView } from './term.js'
import { filesView } from './files.js'
import { dashView } from './dash.js'
import { colorsDialog } from './colors.js'
import { tr, trServer, LANG, LOCALE } from './i18n.js'

document.documentElement.lang = LANG

const KINDS = { term: tr('Terminale'), files: 'SFTP', dash: tr('Stato') }
let sessions = [], settings = {}, tabs = [], active = null, ready = false
const nav = h('nav', { class: 'list', 'aria-label': tr('Sessioni') }), strip = h('div', { class: 'tabs', role: 'tablist' }), stage = h('main'), offline = h('div', { class: 'offline', role: 'status', hidden: true })

// ---- Accesso ----
async function start() {
  let s
  try { s = await (await fetch('api/state')).json() } catch { s = { auth: false } }
  s.auth ? shell() : login(s.setup)
}
function login(setup) {
  const pw = h('input', { type: 'password', autocomplete: setup ? 'new-password' : 'current-password', required: true, minLength: setup ? 10 : 1 })
  const again = h('input', { type: 'password', autocomplete: 'new-password', required: true })
  const err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: 'primary' }, setup ? tr('Crea') : tr('Entra'))
  document.title = tr('Accesso')
  document.body.replaceChildren(h('form', { class: 'login', onsubmit: async e => {
    e.preventDefault(); err.textContent = ''
    if (setup && pw.value !== again.value) return err.textContent = tr('Le due password sono diverse')
    go.disabled = true
    try { await post('login', { password: pw.value }); location.reload() } catch (x) { err.textContent = x.message; go.disabled = false; pw.select() }
  } }, h('h1', {}, setup ? tr('Scegli la password') : tr('Accesso')), setup && h('p', {}, tr('Almeno 10 caratteri. Se la dimentichi non si può recuperare e i dati salvati vanno reinseriti.')),
    field(tr('Password'), pw), setup && field(tr('Ripeti la password'), again), err, go))
  pw.focus()
}

// ---- Pagina ----
function shell() {
  document.title = tr('Terminale')
  // Su telefono Impostazioni ed Esci stanno in fondo al menu, così la barra resta alle schede
  const buttons = where => [h('button', { class: where, onclick: () => { if (innerWidth <= 760) document.body.classList.remove('side'); options() } }, icon('gear'), h('span', {}, tr('Impostazioni'))), h('button', { class: where, onclick: exit }, icon('exit'), h('span', {}, tr('Esci')))]
  const side = h('aside', {}, h('div', { class: 'row' }, h('h1', {}, tr('Sessioni')), h('button', { class: 'primary', onclick: () => edit() }, icon('plus'), tr('Nuova'))), nav, h('div', { class: 'more' }, buttons()))
  const menu = h('button', { class: 'menu', 'aria-label': tr('Mostra o nascondi le sessioni'), onclick: () => document.body.classList.toggle('side') }, '☰')
  document.body.replaceChildren(h('header', {}, menu, strip, buttons('top')), side, stage, offline)
  if (innerWidth > 760) document.body.classList.add('side')
  link.on = {
    out: m => tabs.find(t => t.termId === m.id)?.view.out(m.d),
    end: m => tabs.find(t => t.termId === m.id)?.view.end(),
    ask, up, down,
  }
  link.open()
}
async function up() {
  offline.hidden = true
  const r = await link.call('init').catch(() => null)
  if (!r) return
  sessions = r.sessions; settings = r.settings; drawNav()
  settings.fontSize = local.get('font', settings.fontSize || 14)
  if (ready) return tabs.forEach(t => t.view.up?.())
  ready = true
  // Ritrova i terminali rimasti aperti sul server
  for (const t of r.terms) { const s = sessions.find(s => s.id === t.session) || { id: t.session, name: t.name, host: t.name }; openTab(s, 'term', t.id) }
  if (!tabs.length) home()
}
let tries = 0
async function down(code) {
  if (code === 4001) return location.reload()
  offline.textContent = tr('Collegamento interrotto, riprovo…'); offline.hidden = false
  setTimeout(async () => {
    try { const s = await (await fetch('api/state')).json(); if (!s.auth) return location.reload(); tries = 0 } catch { tries++; return down() }
    link.open()
  }, Math.min(15e3, 1000 * 2 ** tries))
}
async function ask(q) {
  const inputs = q.fields.map(f => h('input', { type: f.secret ? 'password' : 'text', autocomplete: 'off' }))
  link.answer(q.id, await dialog({ title: trServer(q.title), yes: trServer(q.yes) || tr('Continua'), danger: q.danger }, h('div', {}, h('p', { class: 'pre' }, trServer(q.text)), q.fields.map((f, i) => field(f.label, inputs[i]))), () => inputs.map(i => i.value)))
}
async function exit() {
  const open = tabs.filter(t => t.termId).length
  if (open && !await confirmBox(tr('Uscire?'), open === 1 ? tr('Il terminale aperto resta attivo sul server per il tempo scelto nelle impostazioni.') : tr('I {0} terminali aperti restano attivi sul server per il tempo scelto nelle impostazioni.', open), tr('Esci'), false)) return
  link.stop = true; await post('logout').catch(() => {}); location.reload()
}

// ---- Sessioni ----
function home() {
  if (active) return
  stage.replaceChildren(h('div', { class: 'home' }, h('p', {}, sessions.length ? tr('Scegli una sessione dall’elenco per aprire il terminale.') : tr('Non c’è ancora nessuna sessione.')), !sessions.length && h('button', { class: 'primary', onclick: () => edit() }, tr('Aggiungi il primo server'))))
}
function drawNav() {
  const groups = Map.groupBy ? Map.groupBy(sessions, s => s.group) : sessions.reduce((m, s) => m.set(s.group, [...(m.get(s.group) || []), s]), new Map())
  const cmp = (a, b) => a.localeCompare(b, LOCALE, { numeric: true })
  nav.replaceChildren(...[...groups].sort((a, b) => cmp(a[0], b[0])).map(([g, list]) => h('section', {}, g && h('h2', {}, g), list.sort((a, b) => cmp(a.name, b.name)).map(s =>
    h('div', { class: 'item' }, h('button', { class: 'open', onclick: () => openTab(s, 'term') }, h('b', {}, s.name), h('small', {}, `${s.user}@${s.host}${s.port === 22 ? '' : ':' + s.port}`)),
      h('div', { class: 'acts' }, h('button', { onclick: () => openTab(s, 'files') }, icon('files'), 'SFTP'), h('button', { onclick: () => openTab(s, 'dash') }, icon('dash'), tr('Stato')), h('button', { onclick: () => edit(s) }, icon('edit'), tr('Modifica'))))))))
  if (!tabs.length) home()
}
async function edit(s = {}) {
  const f = {
    name: h('input', { value: s.name || '', placeholder: tr('es. Raspberry') }), group: h('input', { value: s.group || '', list: 'groups' }),
    host: h('input', { value: s.host || '', required: true, autocapitalize: 'off', spellcheck: false }), port: h('input', { type: 'number', min: 1, max: 65535, value: s.port || 22 }),
    user: h('input', { value: s.user || '', required: true, autocapitalize: 'off', spellcheck: false, autocomplete: 'off' }),
    auth: h('select', { onchange: sync }, h('option', { value: 'password' }, tr('Password')), h('option', { value: 'key' }, tr('Chiave privata'))),
    password: h('input', { type: 'password', autocomplete: 'new-password', placeholder: s.hasPassword ? tr('salvata') : '' }), forget: h('input', { type: 'checkbox' }),
    key: h('textarea', { rows: 5, spellcheck: false, placeholder: s.hasKey ? tr('salvata') : '-----BEGIN OPENSSH PRIVATE KEY-----' }), passphrase: h('input', { type: 'password', autocomplete: 'new-password' }),
  }
  const file = h('input', { type: 'file', onchange: async () => { if (file.files[0]) f.key.value = await file.files[0].text() } })
  const byPw = h('div', {}, field(tr('Password'), f.password, s.hasPassword ? tr('Lascia vuoto per tenere quella salvata.') : tr('Lascia vuoto per scriverla a ogni collegamento.')), s.hasPassword && h('label', { class: 'check' }, f.forget, tr('Dimentica la password salvata')))
  const byKey = h('div', {}, field(tr('Chiave privata'), f.key, s.hasKey ? tr('Lascia vuoto per tenere quella salvata.') : tr('Incollala, oppure scegli il file qui sotto.')), file, field(tr('Passphrase della chiave'), f.passphrase, tr('Solo se la chiave ne ha una.')))
  function sync() { byPw.hidden = f.auth.value !== 'password'; byKey.hidden = !byPw.hidden }
  f.auth.value = s.auth || 'password'; sync()
  const del = s.id && (close => h('button', { type: 'button', class: 'danger left', onclick: async () => {
    if (!await confirmBox(tr('Eliminare la sessione?'), tr('{0}\n\nSi cancellano anche le credenziali salvate qui. Sul server non cambia niente.', s.name), tr('Elimina'))) return
    try { sessions = await link.call('deleteSession', s.id); drawNav(); close() } catch (e) { toast(e.message) }
  } }, icon('trash'), tr('Elimina')))
  await dialog({ title: s.id ? tr('Modifica sessione') : tr('Nuova sessione'), yes: tr('Salva'), extra: del }, h('div', {},
    h('div', { class: 'two' }, field(tr('Nome'), f.name), field(tr('Gruppo'), f.group)), h('datalist', { id: 'groups' }, [...new Set(sessions.map(x => x.group).filter(Boolean))].map(g => h('option', { value: g }))),
    h('div', { class: 'two wide' }, field(tr('Server'), f.host), field(tr('Porta'), f.port)), h('div', { class: 'two' }, field(tr('Utente'), f.user), field(tr('Accesso con'), f.auth)), byPw, byKey),
  async () => {
    sessions = await link.call('saveSession', { id: s.id, name: f.name.value, group: f.group.value, host: f.host.value, port: f.port.value, user: f.user.value, auth: f.auth.value, password: f.password.value, forget: f.forget.checked, key: f.key.value, passphrase: f.passphrase.value })
    drawNav()
  })
}

// ---- Impostazioni ----
const UNITS = [[1440, tr('giorni')], [60, tr('ore')], [1, tr('minuti')]]
async function options() {
  // Durata: numero e unità. value() la dà in minuti
  const time = (minutes, min, label) => {
    const u = minutes ? UNITS.find(([m]) => minutes % m === 0)[0] : 60
    const n = h('input', { type: 'number', min, max: 525600, step: 1, required: true, value: minutes / u }), unit = h('select', {}, UNITS.map(([m, t]) => h('option', { value: m }, t)))
    unit.value = u
    return { el: h('div', { class: 'two' }, field(label, n), field(tr('Unità'), unit)), value: () => n.value * unit.value }
  }
  const keep = time(settings.keepMinutes, 0, tr('Terminali attivi a pagina chiusa')), login = time(settings.loginMinutes, 1, tr('Richiedi la password dopo'))
  const stay = h('input', { type: 'checkbox', checked: settings.loginKeep })
  const font = h('input', { type: 'number', min: 8, max: 32, required: true, value: settings.fontSize })
  // Colori e password hanno una finestra loro: qui solo le voci per aprirle
  const go = (name, label, hint, open) => h('button', { type: 'button', class: 'go', onclick: e => { e.currentTarget.closest('dialog').close(); open() } }, icon(name), h('span', {}, label, h('small', {}, hint)), icon('next'))
  await dialog({ title: tr('Impostazioni'), yes: tr('Salva') }, h('div', {},
    h('h3', {}, tr('Accesso')), login.el, h('small', {}, tr('Conta da quando chiudi la pagina: finché è aperta non scade.')),
    h('label', { class: 'check' }, stay, tr('Resta collegato anche se chiudo il browser')),
    h('h3', {}, tr('Terminali')), keep.el, h('small', {}, tr('Dopo questo tempo senza nessuno collegato, i terminali si chiudono. 0 = subito.')), field(tr('Grandezza del testo'), font, tr('Vale solo per questo browser.')),
    h('div', { class: 'gos' }, go('palette', tr('Colori'), tr('Tema e colori di pagina e terminale'), colorsDialog), go('lock', tr('Cambia password'), tr('Quella con cui entri in questa pagina'), password))),
  async () => { const size = Number(font.value); settings = { ...await link.call('saveSettings', { keepMinutes: keep.value(), loginMinutes: login.value(), loginKeep: stay.checked }), fontSize: size }; local.set('font', size); await fetch('api/state').catch(() => {}); tabs.forEach(t => t.view.font?.(settings.fontSize)) })
}
async function password() {
  const old = h('input', { type: 'password', autocomplete: 'current-password', required: true }), next = h('input', { type: 'password', autocomplete: 'new-password', required: true, minLength: 10 }), again = h('input', { type: 'password', autocomplete: 'new-password', required: true })
  if (await dialog({ title: tr('Cambia password'), yes: tr('Cambia') }, h('div', {}, field(tr('Password attuale'), old), field(tr('Password nuova'), next, tr('Almeno 10 caratteri.')), field(tr('Ripeti la nuova'), again)), async () => {
    if (next.value !== again.value) throw new Error(tr('Le due password nuove sono diverse'))
    await post('password', { old: old.value, next: next.value })
  })) toast(tr('Password cambiata. Gli altri dispositivi devono rientrare.'), false)
}

// ---- Schede ----
function openTab(s, kind, termId = null) {
  // File e stato: una scheda sola per server. I terminali quanti ne vuoi.
  const same = kind !== 'term' && tabs.find(t => t.kind === kind && t.session.id === s.id)
  if (innerWidth <= 760) document.body.classList.remove('side')
  if (same) return select(same)
  const t = { session: s, kind, termId }
  t.view = kind === 'term' ? termView(s, t, settings) : kind === 'files' ? filesView(s) : dashView(s)
  t.el = h('div', { class: 'tab' }, h('button', { role: 'tab', onclick: () => select(t) }, icon(kind), s.name, kind !== 'term' && h('small', {}, ' ' + KINDS[kind])), h('button', { class: 'x', 'aria-label': tr('Chiudi {0}', s.name), onclick: () => closeTabs([t]) }, '×'))
  menuOn(t)
  if (!tabs.length) stage.replaceChildren()
  tabs.push(t); strip.append(t.el); stage.append(t.view.el); select(t)
}
function select(t) {
  if (active && active !== t) active.view.hide?.()
  active = t
  for (const x of tabs) { x.view.el.hidden = x !== t; x.el.firstChild.setAttribute('aria-selected', x === t) }
  t.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); t.view.show()
}
// Chiude una o più schede con una conferma sola. next: quella da mostrare se sparisce l'attiva
async function closeTabs(list, next) {
  const n = list.filter(t => t.termId).length
  if (n && !await confirmBox(n === 1 ? tr('Chiudere il terminale?') : tr('Chiudere {0} terminali?', n), '', tr('Chiudi'))) return
  const i = tabs.indexOf(active)
  for (const t of list) {
    if (!tabs.includes(t)) continue
    tabs.splice(tabs.indexOf(t), 1); t.view.close(); t.el.remove(); t.view.el.remove()
  }
  if (active && !tabs.includes(active)) { active = null; tabs.length ? select(tabs.includes(next) ? next : tabs[Math.min(i, tabs.length - 1)]) : home() }
}
// Menu della scheda: tasto destro, tasto Menu o pressione lunga
let closeMenu = null
function tabMenu(t) {
  closeMenu?.()
  const entry = (text, list, next) => h('button', { type: 'button', role: 'menuitem', disabled: !list.length, onclick: () => { done(); closeTabs(list, next) } }, text)
  const el = h('div', { class: 'tabmenu', role: 'menu' }, entry(tr('Chiudi'), [t]), entry(tr('Chiudi le altre'), tabs.filter(x => x !== t), t), entry(tr('Chiudi tutte'), [...tabs]))
  const outside = e => { if (!el.contains(e.target)) done() }
  const keys = e => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); done(); t.el.firstChild.focus() }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step) { e.preventDefault(); const b = [...el.querySelectorAll('button:enabled')]; b[(b.indexOf(document.activeElement) + step + b.length) % b.length].focus() }
  }
  const done = () => { el.remove(); closeMenu = null; removeEventListener('pointerdown', outside, true); removeEventListener('blur', done); removeEventListener('resize', done) }
  closeMenu = done
  el.addEventListener('keydown', keys); el.addEventListener('contextmenu', e => e.preventDefault())
  document.body.append(el)
  const r = t.el.getBoundingClientRect()
  el.style.top = r.bottom + 4 + 'px'; el.style.left = Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8)) + 'px'
  addEventListener('pointerdown', outside, true); addEventListener('blur', done); addEventListener('resize', done)
  el.querySelector('button').focus()
}
function menuOn(t) {
  let timer, held = false
  const stop = () => clearTimeout(timer)
  t.el.addEventListener('contextmenu', e => { e.preventDefault(); stop(); if (!held) tabMenu(t) })
  // Safari su iPhone non manda contextmenu: la pressione lunga la contiamo noi
  t.el.addEventListener('pointerdown', e => { held = false; stop(); if (e.pointerType === 'touch') timer = setTimeout(() => { held = true; tabMenu(t) }, 500) })
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) t.el.addEventListener(n, stop)
  // Il tocco che ha aperto il menu non deve anche scegliere o chiudere la scheda
  t.el.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); e.stopPropagation() } }, true)
}
start()

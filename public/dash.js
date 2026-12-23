import { h, link, size } from './lib.js'
import { tr, LOCALE } from './i18n.js'

const pct = v => Math.round(v) + '%'
const level = v => v >= 90 ? 'hot' : v >= 75 ? 'warm' : ''
const meter = v => h('div', { class: 'meter ' + level(v) }, h('i', { style: `width:${Math.min(100, Math.max(0, v))}%` }))
const FAKE = /^(tmpfs|devtmpfs|overlay|shm|none|udev|efivarfs|squashfs|\/dev\/loop\d+)$/

// Righe di who con un indirizzo: fuori la console locale e i riquadri interni di tmux e screen.
// null se who manca o è quello di BusyBox, che ha un altro formato
function people(rows = []) {
  if (rows[0] !== 'ok' || rows[1]?.startsWith('USER ')) return null
  return rows.slice(1).map(l => /^(\S+)\s+(\S+)\s+(.+?)\s+\((.+)\)$/.exec(l)).filter(m => m && !/^(tmux\(|:)|:S\.\d+$/.test(m[4])).map(([, user, tty, at, from]) => ({ user, tty, from, at: when(at) }))
}
// L'ora è quella del server: "Dec 23 17:49" (senza anno) oppure "2026-12-23 17:49"
function when(s) {
  const iso = /^\d{4}-/.test(s), y = new Date().getFullYear()
  let d = new Date(iso ? s.replace(' ', 'T') : `${s.replace(/ (\d+:\d+)$/, ` ${y} $1`)}`)
  if (!iso && d - Date.now() > 864e5) d = new Date(d.setFullYear(y - 1))
  return isNaN(d) ? s : d.toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function parse(text) {
  const s = {}; let k
  for (const l of text.split('\n')) if (/^@\w+$/.test(l)) s[k = l.slice(1)] = []; else if (k && l.trim()) s[k].push(l.trim())
  if (!s.end || !s.cpu?.length) throw new Error(tr('Questo server non fornisce i dati: serve Linux'))
  const c = s.cpu[0].split(/\s+/).slice(1, 9).map(Number), mem = Object.fromEntries(s.mem.map(l => { const [a, b] = l.split(/:\s+/); return [a, parseInt(b) * 1024] }))
  const [load, up] = s.load
  let rx = 0, tx = 0
  for (const l of s.net) { const [n, r] = l.split(/:\s*/); if (/^(lo|veth|br-|docker|virbr|zt|tun|wg)/.test(n)) continue; const v = r.split(/\s+/).map(Number); rx += v[0]; tx += v[8] }
  const disks = new Map()
  for (const l of s.disk) { const m = /^(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)%\s+(.+)$/.exec(l); if (m && +m[2] && !FAKE.test(m[1]) && !disks.has(m[1])) disks.set(m[1], { at: m[6], total: m[2] * 1024, used: m[3] * 1024, pct: +m[5] }) }
  return {
    host: s.host, cores: +s.cpu[1], total: c.reduce((a, b) => a + b, 0), idle: c[3] + c[4], load: load.split(' ').slice(0, 3), up: parseFloat(up), mem, rx, tx, disks: [...disks.values()],
    temps: s.temp.map(l => { const i = l.lastIndexOf(' '); return [l.slice(0, i), l.slice(i + 1) / 1000] }).filter(t => t[1] > 0 && t[1] < 150),
    who: people(s.who), procs: s.proc.map(l => l.split(/\s+/)), failed: s.failed.map(l => l.split(/\s+/)[0]),
  }
}
const since = s => { const d = Math.floor(s / 86400), o = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? tr('{0} g {1} h', d, o) : o ? `${o} h ${m} min` : `${m} min` }
const card = (title, value, ...more) => h('section', { class: 'card' }, h('h3', {}, title), value && h('p', { class: 'big' }, value), ...more)

const SPAN = 600e3                                                  // i grafici tengono gli ultimi 10 minuti
const GAP = 15e3                                                    // oltre questa pausa la linea si interrompe
const clock = t => new Date(t).toLocaleTimeString(LOCALE)
const deg = v => Math.round(v) + ' °C'
const speed = v => size(v) + '/s'
const heat = v => v >= 80 ? 'hot' : v >= 70 ? 'warm' : ''
// Fondo scala tondo per la rete: 1, 2 o 5 per una potenza di dieci, in KB, MB o GB
function roof(v) {
  let unit = 1024
  while (v > 1000 * unit) unit *= 1024
  const n = Math.max(v / unit, unit === 1024 ? 10 : 1), p = 10 ** Math.floor(Math.log10(n))
  return unit * p * [1, 2, 5, 10].find(k => k * p >= n)
}
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e }

// Un grafico: key è il campo del campione, range calcola gli estremi della scala
function chart(title, key, format, range) {
  const area = svg('path', { class: 'area' }), line = svg('path', { class: 'line' })
  const now = h('b', {}), dot = h('i', { class: 'dot' }), cross = h('i', { class: 'cross', hidden: true }), tip = h('div', { class: 'tip', hidden: true })
  const marks = [100, 50, 0].map(p => h('span', { style: `bottom:${p}%` })), from = h('span', {}), sum = h('span', {})
  const plot = h('div', { class: 'plot', tabIndex: 0, role: 'img' }, svg('svg', { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, area, line), dot, cross, tip)
  const el = h('section', { class: 'card chart' }, h('div', { class: 'row' }, h('h3', {}, title), now), h('div', { class: 'frame' }, h('div', { class: 'scale', 'aria-hidden': 'true' }, marks), plot), h('div', { class: 'row foot' }, from, sum, h('span', {}, tr('adesso'))))
  let data = [], x = () => 0, y = () => 0, mouse = null, picked = null
  function point() {
    let d = null
    if (mouse != null) d = data.reduce((a, b) => Math.abs(x(b) - mouse) < Math.abs(x(a) - mouse) ? b : a, data[0])
    else if (picked) d = data.includes(picked) ? picked : data[0]
    cross.hidden = tip.hidden = !d
    if (!d) return
    cross.style.left = x(d) + '%'; tip.replaceChildren(h('b', {}, format(d[key])), ' ', clock(d.t))
    tip.style.left = `clamp(0px, calc(${x(d)}% - ${tip.offsetWidth / 2}px), calc(100% - ${tip.offsetWidth}px))`
  }
  plot.addEventListener('pointermove', e => { const r = plot.getBoundingClientRect(); mouse = 100 * (e.clientX - r.left) / r.width; picked = null; point() })
  for (const n of ['pointerleave', 'pointercancel']) plot.addEventListener(n, () => { mouse = null; point() })
  plot.addEventListener('blur', () => { picked = null; point() })
  plot.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step || !data.length) return
    e.preventDefault(); mouse = null
    const i = picked ? data.indexOf(picked) : data.length
    picked = data[Math.max(0, Math.min(data.length - 1, i + step))]; point()
  })
  return {
    el,
    draw(all) {
      data = all.filter(d => d[key] != null)
      el.hidden = !data.length
      if (el.hidden) return
      const last = data.at(-1), end = all.at(-1).t, span = Math.min(SPAN, Math.max(60e3, end - all[0].t)), v = data.map(d => d[key]), lo = Math.min(...v), hi = Math.max(...v), [a, b] = range(lo, hi)
      x = d => 100 - 100 * (end - d.t) / span; y = d => 100 * (d[key] - a) / (b - a)
      const runs = []
      data.forEach((d, i) => { if (!i || d.t - data[i - 1].t > GAP) runs.push([]); runs.at(-1).push(d) })
      const path = r => 'M' + r.map(d => `${(x(d) * 10).toFixed(1)} ${(100 - y(d)).toFixed(2)}`).join('L')
      line.setAttribute('d', runs.map(path).join('')); area.setAttribute('d', runs.map(r => `${path(r)}V100H${(x(r[0]) * 10).toFixed(1)}Z`).join(''))
      dot.style.left = x(last) + '%'; dot.style.bottom = y(last) + '%'
      now.textContent = format(last[key]);
      [b, (a + b) / 2, a].forEach((n, i) => { marks[i].textContent = format(n) })
      from.textContent = span < 90e3 ? tr('{0} s fa', Math.round(span / 1000)) : tr('{0} min fa', Math.round(span / 60e3))
      sum.textContent = tr('min {0} · max {1}', format(lo), format(hi))
      plot.setAttribute('aria-label', `${title}: ${now.textContent}, ${sum.textContent}`)
      point()
    },
  }
}

export function dashView(session) {
  let timer, prev, visible = false, gen = 0, hist = []
  const percent = () => [0, 100]
  const charts = [
    chart(tr('Processore'), 'cpu', pct, percent), chart(tr('Memoria'), 'ram', pct, percent),
    chart(tr('Rete in entrata'), 'rx', speed, (lo, hi) => [0, roof(hi)]), chart(tr('Rete in uscita'), 'tx', speed, (lo, hi) => [0, roof(hi)]),
    chart(tr('Temperatura'), 'temp', deg, (lo, hi) => [Math.min(20, Math.floor(lo / 10) * 10), Math.max(100, Math.ceil(hi / 10) * 10)]),
  ]
  const head = h('p', { class: 'sub' }, tr('Leggo i dati…')), tiles = h('div', { class: 'tiles' }), box = h('div', { class: 'cards' })
  const body = h('div', { class: 'stats', hidden: true }, tiles, h('div', { class: 'charts' }, charts.map(c => c.el)), box), el = h('div', { class: 'view dash' }, head, body)
  async function tick(g) {
    if (!visible || g !== gen) return
    try {
      const d = parse(await link.call('stats', session.id)), t = Date.now()
      if (!visible || g !== gen) return
      if (prev) draw(d, prev, t)
      timer = setTimeout(tick, prev ? 3000 : 700, g)
      prev = { ...d, t }
    } catch (e) { if (g !== gen) return; prev = null; head.replaceChildren(e.message + ' ', h('button', { onclick: () => tick(g) }, tr('Riprova'))) }
  }
  function draw(d, p, t) {
    const sec = Math.max(.1, (t - p.t) / 1000), dt = d.total - p.total, cpu = dt > 0 ? 100 * (1 - (d.idle - p.idle) / dt) : 0
    const used = d.mem.MemTotal - d.mem.MemAvailable, swap = d.mem.SwapTotal - d.mem.SwapFree, ram = 100 * used / d.mem.MemTotal
    const top = d.temps.reduce((a, b) => !a || b[1] > a[1] ? b : a, null)
    hist = [...hist.filter(x => x.t > t - SPAN && x.t < t), { t, cpu, ram, temp: top?.[1], rx: Math.max(0, d.rx - p.rx) / sec, tx: Math.max(0, d.tx - p.tx) / sec }]
    head.textContent = d.host.filter(Boolean).join(' · ')
    body.hidden = false
    tiles.replaceChildren(
      card(tr('Acceso da'), since(d.up), h('p', {}, tr('dal {0}', new Date(t - d.up * 1000).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' })))),
      card(tr('Processore'), pct(cpu), meter(cpu), h('p', {}, tr('{0} core · carico {1}', d.cores, d.load.join('  ')))),
      card(tr('Memoria'), pct(ram), meter(ram), h('p', {}, tr('{0} di {1}', size(used), size(d.mem.MemTotal))), d.mem.SwapTotal > 0 && h('p', {}, tr('Swap {0} di {1}', size(swap), size(d.mem.SwapTotal)))),
      top ? card(tr('Temperatura'), deg(top[1]), h('div', { class: 'meter ' + heat(top[1]) }, h('i', { style: `width:${Math.min(100, top[1])}%` })), h('p', {}, top[0] + (heat(top[1]) ? ' · ' + (heat(top[1]) === 'hot' ? tr('molto alta') : tr('alta')) : ''))) : '',
      d.who ? card(tr('Collegati via SSH'), String(d.who.length), h('p', {}, [...new Set(d.who.map(w => w.user))].join(', ') || tr('nessuno'))) : '')
    for (const c of charts) c.draw(hist)
    box.replaceChildren(
      d.failed.length ? card(tr('Servizi in errore'), null, h('ul', {}, d.failed.map(f => h('li', { class: 'hot' }, f)))) : '',
      d.who?.length ? card(tr('Chi è collegato'), null, d.who.map(w => h('div', { class: 'disk' }, h('p', {}, h('b', {}, w.user), h('span', {}, w.from)), h('small', {}, `${tr('dal {0}', w.at)} · ${w.tty}`)))) : '',
      d.disks.length ? card(tr('Dischi'), null, d.disks.map(x => h('div', { class: 'disk' }, h('p', {}, h('b', {}, x.at), h('span', {}, `${tr('{0} di {1}', size(x.used), size(x.total))} · ${x.pct}%`)), meter(x.pct)))) : '',
      d.procs.length ? card(tr('Processi più attivi'), null, h('dl', {}, d.procs.map(r => [h('dt', {}, r.slice(3).join(' ')), h('dd', {}, `${r[1]}% cpu · ${r[2]}% ram`)]))) : '',
      d.temps.length > 1 ? card(tr('Temperature'), null, h('dl', {}, d.temps.map(([n, v]) => [h('dt', {}, n), h('dd', { class: v >= 80 ? 'hot' : '' }, deg(v))]))) : '')
  }
  const start = () => { clearTimeout(timer); prev = null; tick(++gen) }
  return { el, show() { if (!visible) { visible = true; start() } }, hide() { visible = false; clearTimeout(timer) }, up() { if (visible) start() }, close() { this.hide() } }
}

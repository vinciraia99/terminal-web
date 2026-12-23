import { h, link, size } from './lib.js'
import { tr } from './i18n.js'

const pct = v => Math.round(v) + '%'
const level = v => v >= 90 ? 'hot' : v >= 75 ? 'warm' : ''
const meter = v => h('div', { class: 'meter ' + level(v) }, h('i', { style: `width:${Math.min(100, Math.max(0, v))}%` }))
const FAKE = /^(tmpfs|devtmpfs|overlay|shm|none|udev|efivarfs|squashfs|\/dev\/loop\d+)$/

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
    procs: s.proc.map(l => l.split(/\s+/)), failed: s.failed.map(l => l.split(/\s+/)[0]),
  }
}
const since = s => { const d = Math.floor(s / 86400), o = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? tr('{0} g {1} h', d, o) : o ? `${o} h ${m} min` : `${m} min` }
const card = (title, value, ...more) => h('section', { class: 'card' }, h('h3', {}, title), value && h('p', { class: 'big' }, value), ...more)

export function dashView(session) {
  let timer, prev, visible = false, gen = 0
  const box = h('div', { class: 'cards' }), head = h('p', { class: 'sub' }, tr('Leggo i dati…')), el = h('div', { class: 'view dash' }, head, box)
  async function tick(g) {
    if (!visible || g !== gen) return
    try {
      const d = parse(await link.call('stats', session.id)), now = performance.now()
      if (prev) draw(d, prev, (now - prev.t) / 1000)
      timer = setTimeout(tick, prev ? 3000 : 700, g)
      prev = { ...d, t: now }
    } catch (e) { prev = null; head.replaceChildren(e.message + ' ', h('button', { onclick: () => tick(g) }, tr('Riprova'))) }
  }
  function draw(d, p, sec) {
    const dt = d.total - p.total, cpu = dt > 0 ? 100 * (1 - (d.idle - p.idle) / dt) : 0
    const used = d.mem.MemTotal - d.mem.MemAvailable, swap = d.mem.SwapTotal - d.mem.SwapFree, ram = 100 * used / d.mem.MemTotal
    head.textContent = [...d.host, tr('acceso da {0}', since(d.up))].filter(Boolean).join(' · ')
    box.replaceChildren(
      card(tr('Processore'), pct(cpu), meter(cpu), h('p', {}, tr('{0} core · carico {1}', d.cores, d.load.join('  ')))),
      card(tr('Memoria'), pct(ram), meter(ram), h('p', {}, tr('{0} di {1}', size(used), size(d.mem.MemTotal))), d.mem.SwapTotal > 0 && h('p', {}, tr('Swap {0} di {1}', size(swap), size(d.mem.SwapTotal)))),
      card(tr('Rete'), null, h('p', { class: 'big' }, '↓ ' + size(Math.max(0, d.rx - p.rx) / sec) + '/s'), h('p', { class: 'big' }, '↑ ' + size(Math.max(0, d.tx - p.tx) / sec) + '/s')),
      d.temps.length ? card(tr('Temperature'), null, h('dl', {}, d.temps.map(([n, t]) => [h('dt', {}, n), h('dd', { class: t >= 80 ? 'hot' : '' }, t.toFixed(0) + ' °C')]))) : '',
      d.disks.length ? card(tr('Dischi'), null, d.disks.map(x => h('div', { class: 'disk' }, h('p', {}, h('b', {}, x.at), h('span', {}, tr('{0} di {1}', size(x.used), size(x.total)))), meter(x.pct)))) : '',
      d.procs.length ? card(tr('Processi più attivi'), null, h('dl', {}, d.procs.map(r => [h('dt', {}, r.slice(3).join(' ')), h('dd', {}, `${r[1]}% cpu · ${r[2]}% ram`)]))) : '',
      d.failed.length ? card(tr('Servizi in errore'), null, h('ul', {}, d.failed.map(f => h('li', { class: 'hot' }, f)))) : '')
  }
  const start = () => { clearTimeout(timer); prev = null; tick(++gen) }
  return { el, show() { if (!visible) { visible = true; start() } }, hide() { visible = false; clearTimeout(timer) }, up() { if (visible) start() }, close() { this.hide() } }
}

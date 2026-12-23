// Terminale web: SSH a schede, file SFTP e stato dei server. Tutto sotto BASE_PATH (di base /term).
import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { WebSocketServer } from 'ws'
import * as vault from './vault.js'
import { Terminals, Pool } from './ssh.js'
import { rpc } from './rpc.js'

const BASE = '/' + (process.env.BASE_PATH || 'term').replace(/^\/+|\/+$/g, '')
if (!/^(\/[\w-]+)+$/.test(BASE)) throw new Error('BASE_PATH non valido: ' + BASE)
const PORT = Number(process.env.PORT || 8098)
const ORIGINS = (process.env.ORIGINS || 'http://localhost:8098').split(',')
const PEERS = (process.env.PROXY_IPS || '').split(',').filter(Boolean)   // il proxy: solo a lui si crede per l'IP del visitatore
const direct = new net.BlockList()                                 // reti da cui si entra anche senza proxy
for (const n of (process.env.DIRECT_NET || '').split(',').filter(Boolean)) { const [a, b] = n.split('/'); direct.addSubnet(a, Number(b ?? 32)) }
const here = import.meta.dirname

const files = new Map()
const add = (url, file, type) => files.set(url, { body: fs.readFileSync(path.join(here, file)), type })
add('/', 'public/index.html', 'text/html; charset=utf-8')
for (const f of ['app.js', 'term.js', 'files.js', 'dash.js', 'lib.js', 'colors.js', 'i18n.js']) add('/' + f, 'public/' + f, 'text/javascript; charset=utf-8')
add('/style.css', 'public/style.css', 'text/css; charset=utf-8')
add('/icon.svg', 'public/icon.svg', 'image/svg+xml')
add('/v/xterm.mjs', 'node_modules/@xterm/xterm/lib/xterm.mjs', 'text/javascript')
add('/v/xterm.css', 'node_modules/@xterm/xterm/css/xterm.css', 'text/css')
add('/v/fit.mjs', 'node_modules/@xterm/addon-fit/lib/addon-fit.mjs', 'text/javascript')
add('/v/links.mjs', 'node_modules/@xterm/addon-web-links/lib/addon-web-links.mjs', 'text/javascript')
for (const f of files.values()) f.etag = '"' + crypto.createHash('sha256').update(f.body).digest('base64url').slice(0, 20) + '"'

const HEAD = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' " + ORIGINS.map(o => o.replace(/^http/, 'ws')).join(' ') + "; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
}

// ---- Login ----
const logins = new Map()   // token -> { seen, sockets }
const fails = new Map()    // ip -> { n, until }
const addr = req => String(req.socket.remoteAddress).replace(/^::ffff:/, '')
const viaProxy = req => PEERS.includes(addr(req))
const ipOf = req => String((viaProxy(req) && req.headers['x-real-ip']) || addr(req))
const peerOk = req => {
  const a = addr(req)
  return a === '127.0.0.1' || a === '::1' || PEERS.includes(a) || (net.isIPv4(a) && direct.check(a))
}
const tokenOf = req => /(?:^|;\s*)term_s=([\w-]{43})/.exec(req.headers.cookie || '')?.[1]
function loginOf(req) {
  const t = tokenOf(req), l = t && logins.get(t)
  if (!l) return null
  if (!l.sockets.size && Date.now() - l.seen > vault.settings().loginMinutes * 60e3) { logins.delete(t); return null }
  l.seen = Date.now()
  return l
}
const cookie = (req, v, age) => `term_s=${v}; Path=${BASE}/; HttpOnly; SameSite=Strict${age == null ? '' : '; Max-Age=' + age}${viaProxy(req) ? '; Secure' : ''}`
// Senza Max-Age il browser butta il cookie quando si chiude. La durata vera la controlla loginOf
const giveCookie = (req, res, t) => res.setHeader('Set-Cookie', cookie(req, t, vault.settings().loginKeep ? 400 * 86400 : null))
function newLogin(req, res) {
  const t = crypto.randomBytes(32).toString('base64url')
  logins.set(t, { seen: Date.now(), sockets: new Set() })
  giveCookie(req, res, t)
}
const dropLogins = keep => { for (const [t, l] of logins) if (l !== keep) { logins.delete(t); for (const s of l.sockets) s.close(4001) } }

const json = (res, code, o) => { res.writeHead(code, { ...HEAD, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)) }
async function body(req) {
  let n = 0; const parts = []
  for await (const c of req) { if ((n += c.length) > 16384) throw new Error('Richiesta troppo grande'); parts.push(c) }
  return JSON.parse(Buffer.concat(parts).toString() || '{}')
}

const terms = new Terminals(), pool = new Pool()

async function api(req, res, url, name) {
  if (name === 'state' && req.method === 'GET') {
    const auth = !!loginOf(req)
    if (auth) giveCookie(req, res, tokenOf(req))   // così segue le impostazioni appena cambiate
    return json(res, 200, { setup: !vault.exists(), auth })
  }
  // Le scritture valgono solo se partono dalla nostra pagina
  if (req.method !== 'GET' && !ORIGINS.includes(req.headers.origin)) return json(res, 403, { error: 'Origine non valida' })

  if (name === 'login' && req.method === 'POST') {
    const ip = ipOf(req), f = fails.get(ip)
    if (f && f.until > Date.now()) return json(res, 200, { error: `Troppi tentativi: riprova fra ${Math.ceil((f.until - Date.now()) / 60e3)} min` })
    const { password } = await body(req)
    if (typeof password !== 'string' || !password) return json(res, 200, { error: 'Scrivi la password' })
    if (!vault.exists()) {
      if (password.length < 10) return json(res, 200, { error: 'Servono almeno 10 caratteri' })
      await vault.create(password)
      console.log('password principale creata da', ip)
    } else if (!await vault.unlock(password)) {
      const n = (f?.n || 0) + 1
      fails.set(ip, { n, until: n >= 5 ? Date.now() + Math.min(60, 2 ** (n - 5)) * 60e3 : 0 })
      console.log('password sbagliata da', ip, 'tentativo', n)
      return json(res, 200, { error: 'Password sbagliata' })
    }
    fails.delete(ip); newLogin(req, res)
    console.log('accesso da', ip)
    return json(res, 200, { ok: true })
  }

  const login = loginOf(req)
  if (!login) return json(res, 401, { error: 'Accesso scaduto' })
  if (name === 'logout' && req.method === 'POST') {
    logins.delete(tokenOf(req)); for (const s of login.sockets) s.close(4001)
    res.setHeader('Set-Cookie', cookie(req, '', 0))
    return json(res, 200, { ok: true })
  }
  if (name === 'password' && req.method === 'POST') {
    const { old, next } = await body(req)
    if (typeof next !== 'string' || next.length < 10) return json(res, 200, { error: 'Servono almeno 10 caratteri' })
    if (!await vault.change(String(old), next)) return json(res, 200, { error: 'La password attuale è sbagliata' })
    dropLogins(login)
    return json(res, 200, { ok: true })
  }

  const session = url.searchParams.get('s'), file = url.searchParams.get('p')
  if (name === 'download' && req.method === 'GET') {
    // Solo come download richiesto dalla nostra pagina, mai aperto da un altro sito
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return json(res, 403, { error: 'Origine non valida' })
    const { sftp, release } = await pool.sftp(session)
    res.on('close', release)
    const st = await sftp.stat(file)
    const rs = sftp.raw.createReadStream(file)
    rs.once('error', e => { if (res.headersSent) res.destroy(); else json(res, 500, { error: e.message }) })
    rs.once('open', () => {
      res.writeHead(200, { ...HEAD, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', ...(st.size ? { 'Content-Length': st.size } : {}),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.posix.basename(file)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}` })
      rs.pipe(res)
    })
    res.on('close', () => rs.destroy())
    return
  }
  if (name === 'upload' && req.method === 'PUT') {
    const { sftp, release } = await pool.sftp(session)
    const existed = await sftp.stat(file).then(() => true, () => false)
    const ws = sftp.raw.createWriteStream(file)
    let ended = false
    const finish = (code, o) => { if (ended) return; ended = true; release(); if (!res.destroyed) json(res, code, o) }
    ws.once('error', e => { req.resume(); finish(200, { error: e.message }) })
    ws.once('close', () => finish(200, { ok: true }))
    req.once('close', () => {
      if (req.complete || ended) return
      ended = true; ws.destroy()
      // Caricamento interrotto: un file nuovo a metà si toglie, uno che c'era già si lascia
      ;(existed ? Promise.resolve() : sftp.unlink(file).catch(() => {})).finally(release)
    })
    req.pipe(ws)
    return
  }
  json(res, 404, { error: 'Non trovato' })
}

const server = http.createServer(async (req, res) => {
  try {
    if (!peerOk(req)) return req.socket.destroy()
    const url = new URL(req.url, 'http://x')
    if (url.pathname === '/health') { res.writeHead(200); return res.end('ok') }
    if (url.pathname === BASE || url.pathname === '/') { res.writeHead(302, { Location: BASE + '/' }); return res.end() }
    if (!url.pathname.startsWith(BASE + '/')) { res.writeHead(404); return res.end() }
    const p = url.pathname.slice(BASE.length)
    if (p.startsWith('/api/')) return await api(req, res, url, p.slice(5))
    const f = files.get(p)
    if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404, HEAD); return res.end() }
    const h = { ...HEAD, 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': 'no-cache' }
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end() }
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : f.body)
  } catch (e) {
    if (!res.headersSent) json(res, 200, { error: e.message || 'Errore' }); else res.destroy()
  }
})
server.requestTimeout = 0   // i caricamenti grandi durano quanto serve
server.headersTimeout = 20e3

const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 })
server.on('upgrade', (req, sock, head) => {
  sock.on('error', () => {})
  const login = peerOk(req) && req.url === BASE + '/ws' && ORIGINS.includes(req.headers.origin) && loginOf(req)
  if (!login || !vault.open()) return sock.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
  wss.handleUpgrade(req, sock, head, ws => {
    login.sockets.add(ws)
    ws.alive = true
    ws.on('pong', () => { ws.alive = true; login.seen = Date.now() })
    ws.on('close', () => { login.sockets.delete(ws); login.seen = Date.now() })
    ws.on('error', () => {})
    rpc(ws, { terms, pool })
  })
})
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping() } }
}, 30e3)
setInterval(() => {
  terms.sweep(vault.settings().keepMinutes)
  for (const [ip, f] of fails) if (f.until && f.until < Date.now() - 86400e3) fails.delete(ip)
}, 15e3)

process.on('unhandledRejection', e => console.error('errore', e?.message))
process.on('SIGTERM', () => process.exit(0))
server.listen(PORT, '0.0.0.0', () => console.log('in ascolto su', PORT))

// Connessioni SSH: terminali che sopravvivono al browser, e connessioni condivise per file e stato.
import net from 'node:net'
import crypto from 'node:crypto'
import { StringDecoder } from 'node:string_decoder'
import { promisify } from 'node:util'
import ssh2 from 'ssh2'
import * as vault from './vault.js'

const KEEP_OUT = 256 * 1024   // ultimi caratteri tenuti per ogni terminale
const HIGH = 2 << 20          // oltre questa coda verso il browser il terminale aspetta

const friendly = e => {
  const m = String(e?.message || e)
  if (/All configured authentication methods failed/.test(m)) return 'Accesso rifiutato: controlla utente, password o chiave'
  if (/ECONNREFUSED/.test(m)) return 'Connessione rifiutata: SSH non risponde su questa porta'
  if (/EHOSTUNREACH|ENETUNREACH/.test(m)) return 'Server non raggiungibile'
  if (/ENOTFOUND|EAI_AGAIN/.test(m)) return 'Nome del server non trovato'
  if (/passphrase|bad decrypt|integrity check/i.test(m)) return 'Passphrase della chiave mancante o sbagliata'
  if (/Cannot parse privateKey|Unsupported key format/.test(m)) return 'Formato della chiave privata non riconosciuto'
  return m
}

export const sessionOf = id => {
  const s = vault.data().sessions.find(s => s.id === id)
  if (!s) throw new Error('Sessione non trovata')
  return s
}

const dial = (host, port) => new Promise((ok, no) => {
  const s = net.connect({ host, port })
  const t = setTimeout(() => { s.destroy(); no(new Error('Il server non risponde (10 secondi)')) }, 10e3)
  s.once('connect', () => { clearTimeout(t); s.setNoDelay(true); ok(s) })
  s.once('error', e => { clearTimeout(t); no(e) })
})

// ask({ title, text, fields:[{label,secret}] }) -> valori, oppure null se annullato
async function connect(s, ask) {
  let password = s.password
  if (s.auth === 'password' && !password) {
    const v = await ask({ title: s.name, text: `Password di ${s.user}@${s.host}`, fields: [{ label: 'Password', secret: true }] })
    if (!v) throw new Error('Annullato')
    password = v[0]
  }
  let sock
  try { sock = await dial(s.host, s.port) } catch (e) { throw new Error(friendly(e)) }
  return new Promise((ok, no) => {
    const c = new ssh2.Client(); let done = false, used = false, why = ''
    const fail = e => { if (done) return; done = true; c.end(); sock.destroy(); no(new Error(why || friendly(e))) }
    c.on('ready', () => { done = true; ok(c) })
    c.on('error', fail)
    c.on('close', () => fail(new Error('Connessione chiusa dal server')))
    c.on('keyboard-interactive', async (name, instr, lang, prompts, finish) => {
      try {
        if (!prompts.length) return finish([])
        if (prompts.length === 1 && password && !used && /password/i.test(prompts[0].prompt)) { used = true; return finish([password]) }
        const v = await ask({ title: s.name, text: instr || `${s.user}@${s.host}`, fields: prompts.map(p => ({ label: p.prompt, secret: !p.echo })) })
        if (!v) { why = 'Annullato'; return fail(new Error(why)) }
        finish(v)
      } catch (e) { fail(e) }
    })
    try {
      c.connect({
        sock, username: s.user, password: s.auth === 'password' ? password : undefined,
        privateKey: s.auth === 'key' ? s.key : undefined, passphrase: s.passphrase || undefined,
        tryKeyboard: true, readyTimeout: 180e3, keepaliveInterval: 30e3, keepaliveCountMax: 4,
        hostVerifier: (k, cb) => {
          const id = `${s.host}:${s.port}`, fp = 'SHA256:' + crypto.createHash('sha256').update(k).digest('base64').replace(/=+$/, '')
          const known = vault.data().hostKeys[id]
          if (known === fp) return cb(true)
          ask({
            title: known ? 'Attenzione: il server è cambiato' : 'Primo collegamento',
            text: known ? `La chiave di ${id} non è quella salvata. Succede dopo una reinstallazione, ma anche se qualcuno si è messo in mezzo.\n\nPrima: ${known}\nAdesso: ${fp}` : `Chiave di ${id}:\n${fp}`,
            fields: [], danger: !!known, yes: known ? 'Accetta la nuova chiave' : 'Fidati e collega',
          }).then(v => {
            if (!v) { why = 'Chiave del server non accettata'; return cb(false) }
            vault.data().hostKeys[id] = fp; vault.save(); cb(true)
          }).catch(e => { why = e.message; cb(false) })
        },
      })
    } catch (e) { fail(e) }
  })
}

export class Terminals {
  all = new Map()
  list() { return [...this.all.values()].map(t => ({ id: t.id, session: t.session, name: t.name })) }

  async open(sid, cols, rows, ask) {
    const s = sessionOf(sid), c = await connect(s, ask)
    const stream = await new Promise((ok, no) => c.shell({ term: 'xterm-256color', cols, rows }, (e, st) => e ? (c.end(), no(e)) : ok(st)))
    const t = { id: crypto.randomUUID(), session: sid, name: s.name, c, stream, out: [], size: 0, viewers: new Set(), left: Date.now(), cols, rows }
    this.all.set(t.id, t)
    const push = text => {
      if (!text) return
      t.out.push(text); t.size += text.length
      while (t.size - t.out[0].length > KEEP_OUT) t.size -= t.out.shift().length
      const msg = JSON.stringify({ t: 'out', id: t.id, d: text })
      for (const ws of t.viewers) ws.send(msg, () => { if (t.paused && [...t.viewers].every(w => w.bufferedAmount < HIGH / 4)) { t.paused = false; stream.resume() } })
      if (!t.paused && [...t.viewers].some(w => w.bufferedAmount > HIGH)) { t.paused = true; stream.pause() }
    }
    const d1 = new StringDecoder('utf8'), d2 = new StringDecoder('utf8')
    stream.on('data', b => push(d1.write(b)))
    stream.stderr.on('data', b => push(d2.write(b)))
    const end = () => {
      if (!this.all.delete(t.id)) return
      for (const ws of t.viewers) ws.send(JSON.stringify({ t: 'end', id: t.id }))
      c.end()
    }
    stream.on('close', end); c.on('close', end); c.on('error', end)
    return t.id
  }
  get(id) { const t = this.all.get(id); if (!t) throw new Error('Terminale chiuso'); return t }
  attach(id, ws) { const t = this.get(id); t.viewers.add(ws); return { text: t.out.join(''), cols: t.cols, rows: t.rows } }
  detach(ws) {
    for (const t of this.all.values()) if (t.viewers.delete(ws)) {
      if (!t.viewers.size) t.left = Date.now()
      if (t.paused) { t.paused = false; t.stream.resume() }
    }
  }
  resize(id, cols, rows) { const t = this.get(id); t.cols = cols; t.rows = rows; t.stream.setWindow(rows, cols, 0, 0) }
  close(id) { const t = this.all.get(id); if (t) { t.stream.end(); t.c.end() } }
  // Chiude i terminali che nessuno guarda da più del tempo scelto
  sweep(minutes) { for (const t of this.all.values()) if (!t.viewers.size && Date.now() - t.left > minutes * 60e3) this.close(t.id) }
}

const METHODS = ['readdir', 'stat', 'lstat', 'unlink', 'rmdir', 'mkdir', 'rename', 'realpath', 'chmod']

export class Pool {
  all = new Map()   // sessione -> { p: Promise<{c, sftp}>, busy, timer }
  use(sid, ask) {
    let e = this.all.get(sid)
    if (!e) {
      if (!ask) throw new Error('Connessione chiusa: riapri i file')
      e = { busy: 0 }
      e.p = connect(sessionOf(sid), ask).then(c => {
        const drop = () => { if (this.all.get(sid) === e) this.all.delete(sid) }
        c.on('close', drop); c.on('error', drop)
        return { c }
      })
      e.p.catch(() => { if (this.all.get(sid) === e) this.all.delete(sid) })
      this.all.set(sid, e)
    }
    e.busy++; clearTimeout(e.timer)
    let freed = false
    const release = () => {
      if (freed) return
      freed = true
      if (--e.busy) return
      e.timer = setTimeout(() => this.drop(sid, e), 300e3)
    }
    return { p: e.p, release }
  }
  drop(sid, only) {
    const e = this.all.get(sid)
    if (!e || (only && e !== only)) return
    this.all.delete(sid); clearTimeout(e.timer); e.p.then(({ c }) => c.end(), () => {})
  }
  async sftp(sid, ask) {
    const { p, release } = this.use(sid, ask)
    try {
      const o = await p
      o.sftp ??= new Promise((ok, no) => o.c.sftp((err, raw) => {
        if (err) { o.sftp = null; return no(new Error('Questo server non offre SFTP')) }
        raw.on('close', () => { o.sftp = null }); raw.on('error', () => {})
        ok(Object.assign({ raw }, Object.fromEntries(METHODS.map(m => [m, promisify(raw[m]).bind(raw)]))))
      }))
      return { sftp: await o.sftp, release }
    } catch (e) { release(); throw e }
  }
  async exec(sid, script, ask) {
    const { p, release } = this.use(sid, ask)
    try {
      const { c } = await p
      return await new Promise((ok, no) => c.exec('sh -s', (err, st) => {
        if (err) return no(err)
        let out = ''; const d = new StringDecoder('utf8')
        const t = setTimeout(() => { st.close(); no(new Error('Il server non risponde')) }, 15e3)
        st.on('data', b => { if (out.length < 1 << 20) out += d.write(b) }); st.stderr.resume()
        st.on('close', () => { clearTimeout(t); ok(out) })
        st.end(script)
      }))
    } finally { release() }
  }
}

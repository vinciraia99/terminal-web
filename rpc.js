// Comandi del browser su WebSocket: { i, m, a } -> { i, r } oppure { i, e }
import crypto from 'node:crypto'
import path from 'node:path'
import * as vault from './vault.js'
import { sessionOf } from './ssh.js'

const str = (v, max, what) => { v = String(v ?? '').trim(); if (v.length > max) throw new Error(`${what}: testo troppo lungo`); return v }
const int = (v, a, b, what) => { v = Number(v); if (!Number.isInteger(v) || v < a || v > b) throw new Error(`${what}: valore non valido`); return v }
const shown = ({ password, key, passphrase, ...s }) => ({ ...s, hasPassword: !!password, hasKey: !!key })

const STATS = `export LC_ALL=C
echo '@host'; hostname 2>/dev/null || cat /etc/hostname; . /etc/os-release 2>/dev/null; echo "$PRETTY_NAME"; uname -rm
echo '@cpu'; head -1 /proc/stat; grep -c ^processor /proc/cpuinfo
echo '@load'; cat /proc/loadavg /proc/uptime
echo '@mem'; grep -E '^(MemTotal|MemAvailable|SwapTotal|SwapFree):' /proc/meminfo
echo '@net'; tail -n +3 /proc/net/dev
echo '@temp'; for z in /sys/class/thermal/thermal_zone*; do [ -r $z/temp ] && echo "$(cat $z/type) $(cat $z/temp 2>/dev/null)"; done
[ -r /sys/class/thermal/thermal_zone0/temp ] || for t in /sys/class/hwmon/hwmon*/temp1_input; do [ -r $t ] && echo "$(cat \${t%/*}/name) $(cat $t 2>/dev/null)"; done
echo '@disk'; df -kP 2>/dev/null | tail -n +2
echo '@proc'; ps -eo pid,pcpu,pmem,comm --sort=-pcpu 2>/dev/null | head -9 | tail -n +2
echo '@who'; command -v who >/dev/null && { echo ok; who 2>/dev/null; }
echo '@failed'; systemctl --failed --no-legend --plain 2>/dev/null | head -20
echo '@end'
`

async function removeAll(sftp, p, st) {
  st ??= await sftp.lstat(p)
  if (!st.isDirectory()) return sftp.unlink(p)   // i collegamenti si tolgono senza seguirli
  for (const f of await sftp.readdir(p)) await removeAll(sftp, path.posix.join(p, f.filename), f.attrs)
  await sftp.rmdir(p)
}

export function rpc(ws, { terms, pool }) {
  const asks = new Map()
  const send = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)) }
  const ask = q => new Promise(ok => {
    if (ws.readyState !== 1) return ok(null)
    const id = crypto.randomUUID(); asks.set(id, ok); send({ t: 'ask', id, ...q })
  })
  const withSftp = async (sid, f) => { const { sftp, release } = await pool.sftp(sid, ask); try { return await f(sftp) } finally { release() } }

  const api = {
    init: () => ({ sessions: vault.data().sessions.map(shown), settings: vault.data().settings, terms: terms.list() }),

    saveSession(o) {
      const all = vault.data().sessions, old = o.id ? sessionOf(o.id) : null
      const s = {
        id: old?.id || crypto.randomUUID(), name: str(o.name, 80, 'Nome') || str(o.host, 255, 'Server'), group: str(o.group, 60, 'Gruppo'),
        host: str(o.host, 255, 'Server'), port: int(o.port || 22, 1, 65535, 'Porta'), user: str(o.user, 64, 'Utente'), auth: o.auth === 'key' ? 'key' : 'password',
      }
      if (!s.host || !s.user) throw new Error('Servono server e utente')
      // Le credenziali salvate valgono solo per lo stesso server: se cambia l'indirizzo vanno riscritte
      const same = old && old.host === s.host && old.port === s.port && old.user === s.user
      if (s.auth === 'password') s.password = o.forget ? '' : String(o.password || '') || (same && old.password) || ''
      else {
        s.key = o.key ? String(o.key).trim() + '\n' : (same && old.key) || ''
        s.passphrase = String(o.passphrase || '') || (!o.key && same && old.passphrase) || ''
        if (!s.key) throw new Error('Incolla la chiave privata')
        if (s.key.length > 32768) throw new Error('Chiave troppo lunga')
      }
      if (old) all[all.indexOf(old)] = s; else all.push(s)
      vault.save(); pool.drop(s.id)
      return vault.data().sessions.map(shown)
    },
    deleteSession(id) {
      const d = vault.data(); d.sessions = d.sessions.filter(s => s.id !== id)
      vault.save(); pool.drop(id)
      return d.sessions.map(shown)
    },
    saveSettings(o) {
      vault.data().settings.keepMinutes = int(o.keepMinutes, 0, 525600, 'Durata')
      vault.save(); return vault.data().settings
    },

    openTerm: (sid, c, r) => terms.open(sid, int(c, 2, 1000, 'Colonne'), int(r, 2, 1000, 'Righe'), ask),
    attach: id => terms.attach(id, ws),
    input: (id, d) => { terms.get(id).stream.write(String(d)) },
    resize: (id, c, r) => terms.resize(id, int(c, 2, 1000, 'Colonne'), int(r, 2, 1000, 'Righe')),
    closeTerm: id => terms.close(id),

    stats: sid => pool.exec(sid, STATS, ask),

    ls: (sid, p) => withSftp(sid, async sftp => {
      const dir = await sftp.realpath(p || '.'), list = await sftp.readdir(dir)
      const out = await Promise.all(list.map(async ({ filename, attrs }) => {
        const link = attrs.isSymbolicLink()
        const target = link ? await sftp.stat(path.posix.join(dir, filename)).catch(() => null) : attrs
        return { name: filename, dir: !!target?.isDirectory(), link, size: target?.size ?? 0, time: attrs.mtime, mode: attrs.mode & 0o7777 }
      }))
      return { dir, list: out }
    }),
    mkdir: (sid, p) => withSftp(sid, s => s.mkdir(p)),
    rename: (sid, a, b) => withSftp(sid, async s => {
      if (await s.lstat(b).then(() => true, () => false)) throw new Error('Esiste già un elemento con questo nome')
      await s.rename(a, b)
    }),
    remove: (sid, p) => withSftp(sid, s => {
      if (path.posix.normalize(p) === '/') throw new Error('Non si può cancellare la radice')
      return removeAll(s, p)
    }),
  }

  ws.on('message', async raw => {
    let m
    try { m = JSON.parse(raw) } catch { return ws.close() }
    if (m.t === 'answer') { asks.get(m.id)?.(Array.isArray(m.v) ? m.v.map(String) : null); asks.delete(m.id); return }
    try {
      if (!Object.hasOwn(api, m.m)) throw new Error('Comando sconosciuto')
      send({ i: m.i, r: await api[m.m](...(m.a || [])) ?? null })
    } catch (e) { send({ i: m.i, e: e.message || 'Errore' }) }
  })
  ws.on('close', () => { terms.detach(ws); for (const ok of asks.values()) ok(null); asks.clear() })
}

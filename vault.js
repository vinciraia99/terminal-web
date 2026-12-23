// Archivio cifrato: scrypt + AES-256-GCM. La chiave sta solo in memoria, dopo il login.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { promisify } from 'node:util'

const FILE = path.join(process.env.DATA || '/data', 'vault.json')
const KDF = { N: 2 ** 15, r: 8, p: 3 }
const scrypt = promisify(crypto.scrypt)
let key = null, kdf = null, state = null

// Una derivazione alla volta: ognuna usa 32 MB
let queue = Promise.resolve()
const derive = (pw, k) => queue = queue.catch(() => {}).then(() => scrypt(pw.normalize('NFC'), Buffer.from(k.salt, 'base64'), 32, { N: k.N, r: k.r, p: k.p, maxmem: 64 << 20 }))

export const exists = () => fs.existsSync(FILE)
export const open = () => !!state
export const data = () => { if (!state) throw new Error('Archivio chiuso'); return state }

function write(k, params) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv)
  const enc = Buffer.concat([c.update(JSON.stringify(state)), c.final()])
  const out = JSON.stringify({ v: 1, kdf: params, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') })
  const tmp = FILE + '.tmp', fd = fs.openSync(tmp, 'w', 0o600)
  try { fs.writeSync(fd, out); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  fs.renameSync(tmp, FILE)
}
// Impostazioni con i valori di base: gli archivi vecchi non hanno tutte le voci
export const settings = () => ({ keepMinutes: 60, loginMinutes: 360, loginKeep: false, ...state?.settings })
export const save = () => write(key, kdf)

export async function create(pw) {
  const params = { ...KDF, salt: crypto.randomBytes(16).toString('base64') }
  const k = await derive(pw, params)
  if (exists()) throw new Error('La password principale esiste già')
  state = { sessions: [], hostKeys: {}, settings: {} }
  key = k; kdf = params; save()
}

async function check(pw) {
  const f = JSON.parse(fs.readFileSync(FILE, 'utf8')), k = await derive(pw, f.kdf)
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(f.iv, 'base64'), { authTagLength: 16 })
    d.setAuthTag(Buffer.from(f.tag, 'base64'))
    return { k, kdf: f.kdf, state: JSON.parse(Buffer.concat([d.update(Buffer.from(f.data, 'base64')), d.final()]).toString()) }
  } catch { return null }
}
export async function unlock(pw) {
  const r = await check(pw)
  if (!r) return false
  if (!state) { key = r.k; kdf = r.kdf; state = r.state }
  return true
}
export async function change(old, next) {
  if (!await check(old)) return false
  const params = { ...KDF, salt: crypto.randomBytes(16).toString('base64') }, k = await derive(next, params)
  write(k, params); key = k; kdf = params
  return true
}

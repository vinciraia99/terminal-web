import { h, link, toast, dialog, field, confirmBox, promptBox, size, local, icon } from './lib.js'
import { tr, trServer, LOCALE } from './i18n.js'

const join = (d, n) => (d === '/' ? '' : d) + '/' + n
const date = t => new Date(t * 1000).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

const octal = m => m.toString(8).padStart(3, '0')
// Pulsante di una riga: icona e testo, su schermi stretti solo l'icona
const act = (name, label, props) => h('button', { title: label, 'aria-label': label, ...props }, icon(name), h('span', {}, label))

const byName = (a, b) => a.name.localeCompare(b.name, LOCALE, { numeric: true })
const SORTS = { name: [tr('Nome'), byName], size: [tr('Dimensione'), (a, b) => a.dir ? 0 : a.size - b.size], time: [tr('Modificato'), (a, b) => a.time - b.time] }

export function filesView(session) {
  let sort = local.get('sort'); if (!SORTS[sort?.by]) sort = { by: 'name', desc: false }
  // Primo clic: nomi dalla A, dimensioni e date dalla più grande e recente. Secondo clic: al contrario.
  const setSort = (by, desc = by === sort.by ? !sort.desc : by !== 'name') => { sort = { by, desc }; local.set('sort', sort); draw() }
  const heads = Object.entries(SORTS).map(([k, [t]]) => h('th', { class: { size: 'num', time: 'date' }[k] || '' }, h('button', { onclick: () => setSort(k) }, t)))
  // Su telefono c'è una colonna sola: l'intestazione mostra l'ordine scelto e al tocco lo inverte
  const now = h('button', { class: 'now', onclick: () => setSort(sort.by) }); heads[0].append(now)
  const pickSort = h('select', { class: 'sort', 'aria-label': tr('Ordina per'), onchange: () => { const [by, d] = pickSort.value.split(' '); setSort(by, d === 'desc') } },
    [['name asc', tr('Nome A-Z')], ['name desc', tr('Nome Z-A')], ['size desc', tr('Più grandi')], ['size asc', tr('Più piccoli')], ['time desc', tr('Più recenti')], ['time asc', tr('Meno recenti')]].map(([v, t]) => h('option', { value: v }, t)))
  let dir = '', list = [], hidden = false, started = false
  const pathIn = h('input', { class: 'path', 'aria-label': tr('Percorso'), spellcheck: false, onkeydown: e => { if (e.key === 'Enter') go(pathIn.value) } })
  const body = h('tbody'), msg = h('p', { class: 'empty' }), jobs = h('div', { class: 'jobs' })
  const pick = h('input', { type: 'file', multiple: true, hidden: true, onchange: () => { upload([...pick.files]); pick.value = '' } })
  const bHidden = h('button', { 'aria-pressed': 'false', onclick: () => { hidden = !hidden; bHidden.setAttribute('aria-pressed', hidden); draw() } }, icon('eye'), tr('Nascosti'))
  const el = h('div', { class: 'view files' },
    h('div', { class: 'bar' }, h('button', { onclick: () => go(dir.replace(/\/[^/]*$/, '') || '/'), title: tr('Cartella superiore') }, icon('up'), tr('Su')), pathIn,
      h('button', { onclick: () => go(dir) }, icon('reload'), tr('Aggiorna')), pickSort, bHidden, h('button', { onclick: newDir }, icon('folderAdd'), tr('Nuova cartella')), h('button', { class: 'primary', onclick: () => pick.click() }, icon('upload'), tr('Carica')), pick),
    jobs, h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, heads, h('th', {}, h('span', { class: 'sr' }, tr('Azioni'))))), body), msg))

  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drop') })
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop') })
  el.addEventListener('drop', e => {
    e.preventDefault(); el.classList.remove('drop')
    const items = [...e.dataTransfer.items].filter(i => i.kind === 'file')
    if (items.some(i => i.webkitGetAsEntry?.()?.isDirectory)) toast(tr('Le cartelle non si possono trascinare: carico solo i file'))
    upload(items.filter(i => !i.webkitGetAsEntry?.()?.isDirectory).map(i => i.getAsFile()).filter(Boolean))
  })

  const tryDo = async f => { try { await f() } catch (e) { toast(e.message) } }
  async function go(p) {
    msg.textContent = list.length ? '' : tr('Carico…')
    try { const r = await link.call('ls', session.id, p); dir = pathIn.value = r.dir; list = r.list; draw() }
    catch (e) { if (list.length) { toast(e.message); pathIn.value = dir } else msg.replaceChildren(e.message + ' ', h('button', { onclick: () => go(p) }, tr('Riprova'))) }
  }
  function draw() {
    const cmp = SORTS[sort.by][1], sign = sort.desc ? -1 : 1
    Object.keys(SORTS).forEach((k, i) => heads[i].setAttribute('aria-sort', k !== sort.by ? 'none' : sort.desc ? 'descending' : 'ascending'))
    now.textContent = `${SORTS[sort.by][0]} ${sort.desc ? '▼' : '▲'}`; now.setAttribute('aria-label', `${tr('Ordina per')}: ${pickSort.querySelector(`[value="${sort.by} ${sort.desc ? 'desc' : 'asc'}"]`).textContent}`)
    pickSort.value = `${sort.by} ${sort.desc ? 'desc' : 'asc'}`
    // Le cartelle restano sempre in cima
    const seen = list.filter(f => hidden || !f.name.startsWith('.')).sort((a, b) => b.dir - a.dir || sign * cmp(a, b) || byName(a, b))
    body.replaceChildren(...seen.map(f => {
      const p = join(dir, f.name)
      return h('tr', {},
        h('td', {}, h('button', { class: 'name' + (f.dir ? ' dir' : ''), onclick: () => f.dir ? go(p) : download(f) }, icon(f.dir ? 'files' : 'file'), f.name + (f.dir ? '/' : ''), f.link && h('small', {}, ' ' + tr('collegamento'))), h('small', { class: 'when' }, (f.dir ? '' : size(f.size) + ' · ') + date(f.time))),
        h('td', { class: 'num' }, f.dir ? '' : size(f.size)), h('td', { class: 'date' }, date(f.time)),
        h('td', { class: 'acts' }, act('lock', tr('Permessi'), { onclick: () => perms(f), disabled: f.mode == null }), act('edit', tr('Rinomina'), { onclick: () => rename(f) }), act('trash', tr('Elimina'), { class: 'danger', onclick: () => remove(f) })))
    }))
    msg.textContent = seen.length ? '' : list.length ? tr('Ci sono solo file nascosti.') : tr('Cartella vuota.')
  }
  async function download(f) {
    const p = join(dir, f.name)
    if (!await confirmBox(tr('Scaricare il file?'), tr('{0}\n{1}, modificato il {2}', f.name, size(f.size), date(f.time)), tr('Scarica'), false)) return
    const a = h('a', { href: `api/download?s=${encodeURIComponent(session.id)}&p=${encodeURIComponent(p)}`, download: '' })
    document.body.append(a); a.click(); a.remove()
  }
  async function newDir() { const n = await promptBox(tr('Nuova cartella'), tr('Nome')); if (n) tryDo(async () => { await link.call('mkdir', session.id, join(dir, n)); await go(dir) }) }
  async function rename(f) { const n = await promptBox(tr('Rinomina'), tr('Nuovo nome'), f.name); if (n && n !== f.name) tryDo(async () => { await link.call('rename', session.id, join(dir, f.name), n.startsWith('/') ? n : join(dir, n)); await go(dir) }) }
  async function perms(f) {
    const p = join(dir, f.name), folder = f.dir && !f.link
    let mode = f.mode
    const num = h('input', { value: octal(mode), required: true, pattern: '[0-7]{3,4}', maxLength: 4, inputMode: 'numeric', autocomplete: 'off', title: tr('Tre o quattro cifre da 0 a 7'), oninput: () => { if (/^[0-7]{3,4}$/.test(num.value)) { mode = parseInt(num.value, 8); boxes.forEach(b => b.show()) } } })
    const boxes = []
    const box = (bit, label) => {
      const i = h('input', { type: 'checkbox', 'aria-label': label, onchange: () => { mode = i.checked ? mode | bit : mode & ~bit; num.value = octal(mode) } })
      boxes.push({ show() { i.checked = !!(mode & bit) } })
      return h('td', {}, h('label', {}, i))
    }
    const can = [[4, tr('Leggi')], [2, tr('Scrivi')], [1, f.dir ? tr('Accedi') : tr('Esegui')]]
    const table = h('table', { class: 'perms' }, h('thead', {}, h('tr', {}, h('td'), can.map(([, t]) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, [[64, tr('Proprietario')], [8, tr('Gruppo')], [1, tr('Altri')]].map(([k, who]) => h('tr', {}, h('th', { scope: 'row' }, who), can.map(([b, t]) => box(b * k, `${who}: ${t}`))))))
    boxes.forEach(b => b.show())
    const all = h('input', { type: 'checkbox' })
    await dialog({ title: tr('Permessi'), yes: tr('Salva') }, h('div', {}, h('p', { class: 'pre' }, p), h('small', {}, tr('Proprietario e gruppo: {0}', f.owner)), table, field(tr('In numero'), num),
      folder && h('label', { class: 'check' }, all, tr('Applica anche al contenuto')), folder && h('small', {}, tr('I file ricevono l’esecuzione solo se l’avevano già.'))),
    async () => {
      if (mode === f.mode && !all.checked) return
      try { await link.call('chmod', session.id, p, mode, all.checked) } finally { await go(dir) }
    })
  }
  async function remove(f) {
    const p = join(dir, f.name)
    if (await confirmBox(f.dir && !f.link ? tr('Eliminare la cartella?') : tr('Eliminare il file?'), p + '\n\n' + (f.dir && !f.link ? tr('Viene eliminato anche tutto quello che contiene. Non si può annullare.') : tr('Non si può annullare.')), tr('Elimina'))) tryDo(async () => { await link.call('remove', session.id, p); await go(dir) })
  }
  async function upload(files) {
    if (!files.length || !dir) return
    const to = dir, same = files.filter(f => list.some(l => l.name === f.name)).map(f => f.name)
    if (same.length && !await confirmBox(tr('Sovrascrivere?'), tr('In questa cartella ci sono già:') + '\n' + same.join('\n'), tr('Sovrascrivi'))) files = files.filter(f => !same.includes(f.name))
    for (const f of files) await one(f, to)
    if (files.length) go(dir)
  }
  const one = (f, to) => new Promise(ok => {
    const bar = h('progress', { max: 1, value: 0 }), r = new XMLHttpRequest()
    const row = h('div', {}, h('span', {}, f.name), bar, h('button', { onclick: () => r.abort() }, tr('Annulla')))
    jobs.append(row)
    const end = err => { row.remove(); if (err) toast(`${f.name}: ${err}`); ok() }
    r.upload.onprogress = e => { if (e.lengthComputable) bar.value = e.loaded / e.total }
    r.onload = () => { let j; try { j = JSON.parse(r.responseText) } catch {} end(j ? trServer(j.error) : tr('il server non ha risposto')) }
    r.onerror = () => end(tr('caricamento interrotto')); r.onabort = () => end(tr('caricamento annullato'))
    r.open('PUT', `api/upload?s=${encodeURIComponent(session.id)}&p=${encodeURIComponent(join(to, f.name))}`)
    r.send(f)
  })
  return { el, show() { if (!started) { started = true; go('') } }, close() {} }
}

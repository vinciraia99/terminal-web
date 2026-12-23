// Colori di terminale e interfaccia: temi pronti e modifiche libere, salvati solo in questo browser
import { h, dialog, field, local, icon } from './lib.js'
import { tr } from './i18n.js'

const UI = { bg: tr('Sfondo'), panel: tr('Pannelli'), line: tr('Bordi'), text: tr('Testo'), dim: tr('Testo secondario'), accent: tr('Accento') }
const MAIN = { background: tr('Sfondo'), foreground: tr('Testo'), cursor: tr('Cursore'), selectionBackground: tr('Selezione') }
const ANSI = { black: tr('Nero'), red: tr('Rosso'), green: tr('Verde'), yellow: tr('Giallo'), blue: tr('Blu'), magenta: tr('Magenta'), cyan: tr('Ciano'), white: tr('Bianco') }
for (const [k, t] of Object.entries(ANSI)) ANSI['bright' + k[0].toUpperCase() + k.slice(1)] = tr('{0} chiaro', t)

// ui: sfondo pannelli bordi testo secondario accento · term: sfondo testo cursore selezione, poi i 16 ANSI
const theme = (name, ui, main, ansi) => {
  const zip = (keys, s) => Object.fromEntries(s.split(' ').map((c, i) => [Object.keys(keys)[i], '#' + c]))
  return { name, ui: zip(UI, ui), term: { ...zip(MAIN, main), ...zip(ANSI, ansi) } }
}
const THEMES = {
  dracula: theme('Dracula', '282a36 21222c 44475a f8f8f2 a6acc8 bd93f9', '282a36 f8f8f2 f8f8f2 44475a', '21222c ff5555 50fa7b f1fa8c bd93f9 ff79c6 8be9fd f8f8f2 6272a4 ff6e6e 69ff94 ffffa5 d6acff ff92df a4ffff ffffff'),
  base: theme(tr('Originale'), '151e1d 1c2726 2e3d3a dbe5e1 93a6a1 6fd3b5', '101716 dbe5e1 6fd3b5 35514b', '1c2524 ef7d78 7fcf8f e2c06d 79a8ea c896dd 6fd3cf dbe5e1 6b7d79 ff9d97 9fe6ac f4d88e 9cc1f6 dfb3f0 95e8e4 ffffff'),
  light: theme(tr('Chiaro'), 'f6f8f7 e9eeec c9d3cf 1d2826 55655f 0d6e57', 'ffffff 1d2826 0d6e57 b9ddd2', '1d2826 b3261e 1f7a33 8a6100 1f5fbf 8a3a9e 0f7378 6b7773 4c5a56 d0382f 2b9444 a67700 3b7ae0 a653bb 168c92 3d4a46'),
  black: theme(tr('Nero'), '000000 0e0e0e 2b2b2b e6e6e6 9a9a9a 6cb2ff', '000000 e6e6e6 6cb2ff 27476b', '1a1a1a ff6b68 5fd068 e5c04f 6cb2ff d58cf0 4fd0d6 d6d6d6 737373 ff928f 8ae691 f5d876 9accff e6b3f7 86e6ea ffffff'),
  nord: theme('Nord', '2e3440 3b4252 4c566a eceff4 b3bccc 88c0d0', '2e3440 d8dee9 d8dee9 4c566a', '3b4252 bf616a a3be8c ebcb8b 81a1c1 b48ead 88c0d0 e5e9f0 616e88 d0757e b4d09c f3d9a0 94b3d2 c5a0bf 8fbcbb eceff4'),
  gruvbox: theme('Gruvbox', '282828 32302f 504945 ebdbb2 bdae93 fabd2f', '282828 ebdbb2 ebdbb2 504945', '3c3836 cc241d 98971a d79921 458588 b16286 689d6a a89984 928374 fb4934 b8bb26 fabd2f 83a598 d3869b 8ec07c ebdbb2'),
  soldark: theme(tr('Solarized scuro'), '002b36 073642 1c4e5a c3cfcf 93a1a1 2aa198', '002b36 93a1a1 93a1a1 0f4a59', '073642 dc322f 859900 b58900 268bd2 d33682 2aa198 eee8d5 586e75 cb4b16 9bb000 d0a000 4fa6e0 6c71c4 3fbdb3 fdf6e3'),
  sollight: theme(tr('Solarized chiaro'), 'fdf6e3 eee8d5 d3cbb7 3b4f56 5f7178 1b756f', 'fdf6e3 586e75 586e75 e0d8c0', '073642 dc322f 718200 9a7400 268bd2 d33682 218a82 7b8a8b 586e75 cb4b16 5f6e00 836300 1f74b0 6c71c4 1b756f 3b4f56'),
}
const HEX = /^#[0-9a-f]{6}$/i
const lum = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }

function load() {
  const s = local.get('colors', {}), id = Object.hasOwn(THEMES, s?.id) ? s.id : 'dracula', t = THEMES[id]
  const merge = (base, o) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, HEX.test(o?.[k]) ? o[k] : v]))
  return { id, ui: merge(t.ui, s?.ui), term: merge(t.term, s?.term) }
}
let now = load()
const listeners = new Set()
export const termTheme = () => ({ ...now.term, cursorAccent: now.term.background })
export const onColors = f => { listeners.add(f); return () => listeners.delete(f) }

function apply(c) {
  now = c
  const st = document.documentElement.style, dark = lum(c.ui.bg) < .2
  for (const k in UI) st.setProperty('--' + k, c.ui[k])
  // Il resto si ricava da solo, così ogni combinazione resta leggibile
  st.setProperty('--deep', `color-mix(in srgb, ${c.ui.bg} ${dark ? 75 : 40}%, ${dark ? '#000' : '#fff'})`)
  st.setProperty('--ink', contrast(c.ui.accent, '#000000') > contrast(c.ui.accent, '#ffffff') ? '#0b1412' : '#ffffff')
  st.setProperty('--hot', dark ? '#ef7d78' : '#b3261e'); st.setProperty('--warm', dark ? '#e2c06d' : '#8a6100'); st.setProperty('--warm-ink', dark ? '#221a05' : '#ffffff')
  st.setProperty('--term-bg', c.term.background); st.setProperty('color-scheme', dark ? 'dark' : 'light')
  for (const f of listeners) f(termTheme())
}
apply(now)

export async function colorsDialog() {
  const before = now, draft = structuredClone(now), inputs = []
  const warn = h('p', { class: 'warn', role: 'status' })
  const refresh = () => {
    apply(structuredClone(draft))
    const bad = [contrast(draft.ui.text, draft.ui.bg) < 3 && tr('Testo e sfondo dell’interfaccia sono troppo simili: si legge male.'), contrast(draft.term.foreground, draft.term.background) < 3 && tr('Testo e sfondo del terminale sono troppo simili: si legge male.')].filter(Boolean)
    warn.textContent = bad.join(' ')
  }
  const pick = (part, k, label) => {
    const i = h('input', { type: 'color', value: draft[part][k], oninput: () => { draft[part][k] = i.value; refresh() } })
    inputs.push(() => { i.value = draft[part][k] })
    return h('label', { class: 'color' }, i, label)
  }
  const grid = (part, keys) => h('div', { class: 'colors' }, Object.entries(keys).map(([k, t]) => pick(part, k, t)))
  const set = id => { Object.assign(draft, structuredClone({ id, ui: THEMES[id].ui, term: THEMES[id].term })); inputs.forEach(f => f()); refresh() }
  const choose = h('select', { onchange: () => set(choose.value) }, Object.entries(THEMES).map(([id, t]) => h('option', { value: id }, t.name)))
  choose.value = draft.id
  const body = h('div', {}, field(tr('Tema di partenza'), choose), h('h3', {}, tr('Interfaccia')), grid('ui', UI), h('h3', {}, tr('Terminale')), grid('term', MAIN),
    h('details', {}, h('summary', {}, tr('I 16 colori dei programmi')), grid('term', ANSI)), warn, h('small', {}, tr('Vedi subito il risultato. I colori valgono solo per questo browser.')))
  const ok = await dialog({ title: tr('Colori'), yes: tr('Salva'), className: 'side-dialog', extra: () => h('button', { type: 'button', class: 'left', onclick: () => set(choose.value) }, icon('reload'), tr('Ripristina il tema')) }, body, () => { local.set('colors', draft) })
  if (!ok) apply(before)
}

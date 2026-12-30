/**
 * The look of the app: show the options of the design-direction skill, and say what is set
 * (.claude/skills/design-direction/SKILL.md).
 *
 *   node scripts/design-direction.mjs sheet [--widths=375x812,768x1024,1366x768]   every option at every width, one sheet
 *   node scripts/design-direction.mjs refs                                         the reference screenshots on one page
 *   node scripts/design-direction.mjs prototype                                    check the one clickable prototype
 *   node scripts/design-direction.mjs status                                       what the project has set today
 *
 * An option is one static file `.claude/sessions/design-direction/option-<id>.html` in the mockup format
 * (docs/agent/mockups.md): its own token stylesheet beside it, invented data, no script, no remote address. `sheet`
 * refuses a file the mockup rules refuse. `--widths` is for a new app whose breakpoints are not in the settings yet.
 * The Human's reply `look: <id>` is heard by scripts/mockups.mjs hear, which opens the page files for writing that look.
 *
 * A reference is a screenshot somebody saw: `refs/refs.json` lists them, `[{ "file": "miro-board.png", "product": "Miro",
 * "screen": "board with a mind map", "kind": "given" | "same" | "other", "from": "<address>", "notes": ["one line", "two"] }]`.
 * One that could not be seen has `"blocked": "<why>"` and no file; one the Human showed in chat has `"given": true`.
 * `refs` refuses a reference with no screenshot that is not marked so: a look nobody saw is a guess, not a reference.
 *
 * The prototype (`prototype.html`) is the one file here that may hold a script. It is not a mockup: `sheet` reads
 * `option-*.html` only, no plan lists it, nothing reads it as an approval, and the folder is git-ignored.
 * Node built-ins and kit modules only.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { sheetHtml } from './mockups.mjs'
import { contentProblems } from './lib/mockups.mjs'
import { breakpointsOf, coverageGaps, bandLabel } from './styleqa/breakpoints.mjs'
import { loadSettings } from './styleqa/config.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DESIGN_DOC = ".interface-design/system.md" || ''
export const DIR = '.claude/sessions/design-direction'
export const SHEET = `${DIR}/sheet.html`
const OPTION = /^option-([a-z0-9]+)\.html$/
export const REFS = `${DIR}/refs`
export const REFS_FILE = `${REFS}/refs.json`
export const REFS_PAGE = `${DIR}/references.html`
export const PROTOTYPE = `${DIR}/prototype.html`
export const PROTOTYPE_VIEW = `${DIR}/prototype-view.html`
const IMAGE = /\.(?:png|jpe?g|webp)$/i
const KINDS = { given: 'the product you named', same: 'a similar product', other: 'another field' }
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** The option files of the folder, by id: [{ id, file }]. */
export function optionsOf(root) {
  let names = []
  try { names = readdirSync(join(root, DIR)) } catch { /* nothing drawn yet */ }
  return names.map((n) => OPTION.exec(n)).filter(Boolean).map((m) => ({ id: m[1], file: `${DIR}/${m[0]}` })).sort((a, b) => a.id.localeCompare(b.id))
}

/** Writes the sheet. Returns { ok, lines }; not ok with fewer than two options or a refused file (nothing is written). */
export function sheet(root, { widths = [] } = {}) {
  const options = optionsOf(root)
  if (options.length < 2) return { ok: false, lines: [`DESIGN: ${options.length} option file(s) in ${DIR} — draw option-a.html, option-b.html and option-c.html first`] }
  const bad = options.flatMap((o) => contentProblems(readFileSync(join(root, o.file), 'utf8')).map((p) => `DESIGN: ${o.file} is refused — ${p}`))
  if (bad.length) return { ok: false, lines: bad }
  const rows = options.map((o) => ({ id: `look ${o.id}`, kind: 'option', page: 'basic pieces', does: `Reply "look: ${o.id}" to choose this one.`, file: o.file }))
  const html = sheetHtml(root, [{ plan: 'design-direction', rows }], widths).replace(/<h1>[^<]*<\/h1>/, '<h1>The look of the app — pick one</h1>').replace('<title>Mockups to approve</title>', '<title>Looks to choose from</title>')
  mkdirSync(join(root, DIR), { recursive: true })
  writeFileSync(join(root, SHEET), html)
  const ids = options.map((o) => o.id)
  return { ok: true, lines: [`DESIGN_SHEET: ${pathToFileURL(join(root, SHEET)).href}`, `Reply: ${ids.map((i) => `look: ${i}`).join(' | ')} | mix: <what from which> | change: <id> <what>`] }
}

/**
 * The references page. Returns { ok, lines }; not ok (nothing written) when refs.json is missing or broken, or when a
 * reference names no product, was seen without its screenshot file or without a line about it, or points outside refs/.
 */
export function refs(root) {
  let list
  try { list = JSON.parse(readFileSync(join(root, REFS_FILE), 'utf8')) } catch { return { ok: false, lines: [`DESIGN_REFS: ${REFS_FILE} is missing or is not JSON — write one entry per reference first`] } }
  if (!Array.isArray(list) || !list.length) return { ok: false, lines: [`DESIGN_REFS: ${REFS_FILE} holds no reference`] }
  const notesOf = (r) => [].concat(r.notes ?? []).map((n) => String(n).trim()).filter(Boolean)
  const bad = []
  list.forEach((r, i) => {
    const n = `reference ${i + 1}${r?.product ? ` (${r.product})` : ''}`
    if (!r?.product) bad.push(`${n} names no product`)
    if (r?.blocked) return
    if (!r?.file && !r?.given) bad.push(`${n} has no screenshot — a look nobody saw is not a reference: take the screenshot, or set "blocked": "<why>"`)
    if (r?.file && (r.file !== basename(String(r.file)) || !IMAGE.test(r.file))) bad.push(`${n}: "${r.file}" must be a png, jpg or webp file name inside ${REFS}/`)
    else if (r?.file && !existsSync(join(root, REFS, r.file))) bad.push(`${n}: ${REFS}/${r.file} does not exist`)
    if (!notesOf(r).length) bad.push(`${n} has no line about what was seen (colour, type, spacing, shape, the distinctive move)`)
  })
  if (bad.length) return { ok: false, lines: bad.map((b) => `DESIGN_REFS: ${b}`) }
  const seen = list.map((r, i) => ({ ...r, n: i + 1 })).filter((r) => !r.blocked)
  const blocked = list.filter((r) => r.blocked)
  const count = (kind) => new Set(seen.filter((r) => r.kind === kind).map((r) => String(r.product).toLowerCase())).size
  const card = (r) => `<section><h2>${r.n} · ${esc(r.product)}${r.screen ? ` — ${esc(r.screen)}` : ''}</h2><p class="from">${esc(KINDS[r.kind] ?? r.kind ?? '')}${r.from ? ` · ${esc(r.from)}` : ''}</p>` +
    (r.file ? `<img src="refs/${esc(encodeURIComponent(r.file))}" alt="${esc(r.product)}">` : '<p class="from">shown by the Human in chat — no file</p>') + `<ul>${notesOf(r).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>References</title><style>body{font:15px system-ui,sans-serif;margin:24px;background:#f4f4f5;color:#18181b}section{margin:0 0 32px}h2{font-size:17px;margin:0 0 2px}.from{margin:0 0 8px;color:#52525b;font-size:13px}img{max-width:100%;max-height:80vh;border:1px solid #a1a1aa;background:#fff}li{margin:2px 0}</style></head><body>` +
    `<h1>What was looked at — say which you like, and what in them</h1>${seen.map(card).join('')}` +
    (blocked.length ? `<h2>Could not be seen</h2><ul>${blocked.map((r) => `<li>${esc(r.product)}${r.from ? ` (${esc(r.from)})` : ''} — ${esc(r.blocked)}</li>`).join('')}</ul>` : '') + '</body></html>'
  writeFileSync(join(root, REFS_PAGE), html)
  const short = count('same') < 2 || count('other') < 1
  return {
    ok: true,
    lines: [
      `DESIGN_REFS: ${pathToFileURL(join(root, REFS_PAGE)).href}`,
      `seen: ${seen.length} (${count('same')} similar product(s), ${count('other')} from another field) · could not be seen: ${blocked.length}`,
      ...(short ? ['NOTE fewer than 2 similar products or none from another field were seen — say why, or look at more'] : []),
      'Reply: like: <numbers> — <what in them> | not: <numbers> | more: <product or address>',
    ],
  }
}

/** Why a prototype file may not be shown: [] when it is one self-contained file. */
export function prototypeProblems(html) {
  const out = []
  if (/<script\b[^>]*\bsrc\s*=/i.test(html)) out.push('a script loaded from a file or an address — the script is written inside the page')
  if (/<(?:iframe|frame|object|embed)\b/i.test(html)) out.push('a frame or an embedded page')
  if (/<link\b[^>]*\bhref\s*=(?!\s*["']?(?:data:|#))/i.test(html) || /<(?:img|video|audio|source)\b[^>]*\bsrc\s*=(?!\s*["']?data:)/i.test(html)) out.push('a file beside the page — styles and pictures are inside the page')
  if (/(?:^|[^:\w])(?:https?:)?\/\/(?!www\.w3\.org\/)[\w-]+(?:\.[\w-]+)+/i.test(html)) out.push('an address of another site — fonts, pictures and code are inside the page or left out')
  if (/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b|\bimport\s*\(/.test(html)) out.push('a network call')
  if (/<(?:base|form)\b/i.test(html) || /<meta\b[^>]*\bhttp-equiv\b/i.test(html)) out.push('a form, a base address or a page header of its own — the frame it is shown in sets those')
  if (/\bRTCPeerConnection\b/.test(html)) out.push('a network call')
  return [...new Set(out)]
}

/**
 * The page the Human opens: the prototype inside a sandboxed frame. The sandbox gives scripts and nothing else, and the
 * frame inherits this page's policy, which stops it loading, sending or leaving for another address. A page cannot
 * forbid every connection (preconnect, WebRTC from a further frame), so what holds is the browser window `openOffline`
 * starts; this is the second layer for a file somebody opens by hand.
 */
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src 'none'; form-action 'none'; base-uri 'none'; webrtc 'block'"
// Runs before the prototype's own scripts: WebRTC is taken from the frame (no browser is sure to enforce `webrtc`), and
// an in-page link sets the hash itself, because in a srcdoc frame "#two" would mean the wrapper's address.
const FIRST = `<script>for (const n of ['RTCPeerConnection', 'webkitRTCPeerConnection']) Object.defineProperty(window, n, { value: undefined });
addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a && !e.defaultPrevented) { e.preventDefault(); location.hash = a.getAttribute('href') } })</script>`

/** Chrome flags for a window with no network at all: every connection goes to a closed port, no name resolves, no UDP. */
export const OFFLINE_FLAGS = ['--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--no-first-run', '--no-default-browser-check']

const chromeHere = () => [process.env.CHROME_PATH, `${process.env.PROGRAMFILES}/Google/Chrome/Application/chrome.exe`,
  `${process.env['PROGRAMFILES(X86)']}/Google/Chrome/Application/chrome.exe`, `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p))

/** The window's own profile. The flag alone does not stop WebRTC's UDP in every Chrome, so the profile says it too. */
export function offlineProfile(dir) {
  mkdirSync(join(dir, 'Default'), { recursive: true })
  writeFileSync(join(dir, 'Default', 'Preferences'), JSON.stringify({ webrtc: { ip_handling_policy: 'disable_non_proxied_udp' } }))
  return dir
}

/** Opens the wrapper in its own Chrome window with no network. False when there is no Chrome. */
export function openOffline(root, { exe = chromeHere(), start = spawn } = {}) {
  if (!exe) return false
  const args = [...OFFLINE_FLAGS, `--user-data-dir=${offlineProfile(join(root, DIR, 'chrome-offline'))}`, '--new-window', pathToFileURL(join(root, PROTOTYPE_VIEW)).href]
  const child = start(exe, args, { detached: true, stdio: 'ignore', windowsHide: false })
  child.on?.('error', () => {})
  child.unref?.()
  return true
}
export function prototypeView(source) {
  // after the doctype, or the page would fall into quirks mode
  const doctype = /^\s*<!doctype[^>]*>/i.exec(source)?.[0] ?? ''
  const html = doctype + FIRST + String(source).slice(doctype.length)
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Prototype</title><style>html,body{margin:0;height:100%}iframe{display:block;border:0;width:100%;height:100%}</style></head><body><iframe sandbox="allow-scripts" title="Prototype" srcdoc="${String(html).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe></body></html>`
}

/** Checks the one prototype. Returns { ok, lines }. */
export function prototype(root) {
  if (!existsSync(join(root, PROTOTYPE))) return { ok: false, lines: [`DESIGN_PROTOTYPE: ${PROTOTYPE} does not exist — it is made after the Human's "look: <id>", for that look only`] }
  const bad = prototypeProblems(readFileSync(join(root, PROTOTYPE), 'utf8'))
  if (bad.length) return { ok: false, lines: bad.map((b) => `DESIGN_PROTOTYPE: refused — ${b}`) }
  writeFileSync(join(root, PROTOTYPE_VIEW), prototypeView(readFileSync(join(root, PROTOTYPE), 'utf8')))
  return { ok: true, lines: [`DESIGN_PROTOTYPE: ${pathToFileURL(join(root, PROTOTYPE_VIEW)).href}`, 'A prototype is not a mockup: it approves nothing and is never committed.', 'Reply: prototype ok | change: <what should behave differently>'] }
}

/** What is set today, as lines. `set` is false while the project names no token file. */
export function status(root, { settings = loadSettings(), designDoc = DESIGN_DOC } = {}) {
  const set = settings.tokenFiles.length > 0
  const bps = breakpointsOf(root, settings)
  const widths = settings.widths.map((w) => Number(String(w).split('x')[0])).filter(Boolean)
  const gaps = coverageGaps(bps, widths)
  return {
    set,
    lines: [
      `DESIGN: ${set ? 'set' : 'none — styleqa.tokenFiles is empty'}`,
      `token files: ${set ? settings.tokenFiles.join(', ') : 'none'}`,
      `design file: ${designDoc ? `${designDoc}${existsSync(join(root, designDoc)) ? '' : ' (missing)'}` : 'none — reuse.designDoc is empty'}`,
      `breakpoints: ${bps.length ? bps.map(bandLabel).join(', ') : 'none read — a token name must hold bp or breakpoint and a px value'}`,
      `check widths: ${settings.widths.join(', ') || 'none'}`,
      ...(gaps.length ? [`no check width inside: ${gaps.map(bandLabel).join(', ')} — add one to styleqa.widths`] : []),
    ],
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const [command, ...rest] = process.argv.slice(2)
  const w = rest.find((a) => a.startsWith('--widths='))
  const widths = w ? w.slice(9).split(',').map((s) => s.trim()).filter((s) => /^\d+x\d+$/.test(s)) : loadSettings().widths
  if (command === 'sheet') {
    const r = sheet(ROOT, { widths })
    for (const l of r.lines) console.log(l)
    if (!r.ok) process.exitCode = 1
  } else if (command === 'refs' || command === 'prototype') {
    const r = command === 'refs' ? refs(ROOT) : prototype(ROOT)
    for (const l of r.lines) console.log(l)
    if (!r.ok) process.exitCode = 1
    else if (command === 'prototype' && rest.includes('--open')) console.log(openOffline(ROOT) ? 'DESIGN_PROTOTYPE: opened in a Chrome window with no network' : 'DESIGN_PROTOTYPE: no Chrome found — open the address yourself; that window is not cut off from the network')
  } else if (command === 'status') for (const l of status(ROOT).lines) console.log(l)
  else {
    console.error('usage: node scripts/design-direction.mjs sheet [--widths=WxH,WxH] | refs | prototype [--open] | status')
    process.exitCode = 2
  }
}

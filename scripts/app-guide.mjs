#!/usr/bin/env node
// Plan 1033: the guide pages in docs/app-guide are the one source of the first-visit tours. This checks them
// against the routes, the process book and the templates, and writes the file the app reads its tours from.
//   node scripts/app-guide.mjs [--check | --write] [--root=<dir>]
// No packages: it reads the header lines and the routes file itself, so it runs before an install.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const rootArg = args.find(a => a.startsWith('--root='))
const root = rootArg
  ? path.resolve(rootArg.slice('--root='.length))
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWrite = args.includes('--write')

const GUIDE_DIR = 'docs/app-guide'
const EXCLUDED = `${GUIDE_DIR}/excluded.json`
const PROCESS_DIR = 'docs/operator/processes'
const ROUTES_FILE = 'src/app/app.routes.ts'
const TEMPLATES_DIR = 'src/app'
const TOURS_FILE = 'public/assets/data/tours.he.json'
// The app's own list of modules: read beside this script, also when `--root` points at another tree.
const MODULES_FILE = new URL('../shared/schemas/modules-pure.ts', import.meta.url)
const PAGE_KEYS = ['id', 'title', 'area', 'routes', 'query', 'modules', 'roles', 'processes', 'priority', 'live']
const TOUR_KEYS = ['readyAnchor', 'steps', 'routes', 'notWithQuery']
const AREAS = ['inventory', 'purchasing', 'recipes', 'events', 'frontdesk', 'restaurant', 'business', 'shell']
const ROLES = ['owner', 'consultant', 'staff']
const STEP_KEYS = ['anchor', 'on', 'title', 'text', 'side', 'ownerOnly', 'module']
const MAX_ID = 40
const MAX_TITLE_WORDS = 4
const MAX_TEXT = 90
const MAX_STEPS = 5

const problems = []
const problem = text => problems.push(text)
const at = file => path.join(root, file)
const read = file => fs.readFileSync(at(file), 'utf8').replace(/\r\n?/g, '\n')
const isText = value => typeof value === 'string' && value !== ''
const isList = value => Array.isArray(value) && value.every(isText)
function readModuleKeys() {
  try {
    const list = /export const MODULE_KEYS\s*=\s*\[([^\]]*)\]/.exec(fs.readFileSync(MODULES_FILE, 'utf8'))[1]
    return [...list.matchAll(/'([^']*)'/g)].map(found => found[1])
  } catch (error) {
    problem(`shared/schemas/modules-pure.ts: MODULE_KEYS cannot be read (${error.code ?? error.message})`)
    return []
  }
}
const moduleKeys = readModuleKeys()

/** An id segment is `:id` in the guide, whatever the routes file calls it (`:orderId`, `:token`). */
const sameIds = route => route.replace(/:[^/]+/g, ':id')

// --- routes ---------------------------------------------------------------------------------------------------------

/** The index just past the string or comment that starts at `i`, or `i` when none does. */
function skipQuiet(text, i) {
  const c = text[i]
  if (c === '/' && text[i + 1] === '/') {
    const end = text.indexOf('\n', i)
    return end === -1 ? text.length : end
  }
  if (c === '/' && text[i + 1] === '*') {
    const end = text.indexOf('*/', i + 2)
    return end === -1 ? text.length : end + 2
  }
  if (c !== '\'' && c !== '"' && c !== '`') return i
  let j = i + 1
  while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1
  return j + 1
}

/** The text without comments, so a part can be recognised by how it starts. */
function stripComments(text) {
  let out = ''
  for (let i = 0; i < text.length;) {
    const next = skipQuiet(text, i)
    if (next === i) out += text[i++]
    else {
      if (text[i] !== '/') out += text.slice(i, next)
      i = next
    }
  }
  return out
}

/** The parts between the top-level commas of the list or object that opens at `open`. */
function splitList(text, open) {
  const parts = []
  let depth = 0
  let from = open + 1
  for (let i = open; i < text.length;) {
    const next = skipQuiet(text, i)
    if (next !== i) {
      i = next
      continue
    }
    const c = text[i]
    if ('([{'.includes(c)) depth++
    else if (')]}'.includes(c)) depth--
    if (depth === 0 || (depth === 1 && c === ',')) {
      parts.push(text.slice(from, i).trim())
      from = i + 1
      if (depth === 0) break
    }
    i++
  }
  return parts.filter(part => part !== '')
}

function properties(object) {
  const found = {}
  for (const part of splitList(object, 0)) {
    const named = /^([A-Za-z]+)\s*(?::([\s\S]*))?$/.exec(part)
    if (named) found[named[1]] = named[2]?.trim() ?? named[1]
  }
  return found
}

const quoted = text => [...text.matchAll(/'([^']*)'|"([^"]*)"/g)].map(m => m[1] ?? m[2])
const join = (parent, child) => [parent, child].filter(Boolean).join('/')

/** One route object: adds it to `routes` when it draws a page, and walks its children. */
function walkRoute(object, routePath, parentKeys, routes) {
  const found = properties(object)
  const full = join(routePath.parent, routePath.own)
  const guard = /moduleGuard\(\s*\[([^\]]*)\]/.exec(found.canActivate ?? '')
  const keys = guard ? quoted(guard[1]) : parentKeys
  if (found.redirectTo !== undefined || routePath.own === '**') return
  if (found.children !== undefined) {
    walkRoutes(found.children, full, keys, routes)
    return
  }
  if (found.loadComponent !== undefined || found.component !== undefined) routes.set(sameIds(`/${full}`), keys)
}

function walkRoutes(list, parent, keys, routes) {
  for (const part of splitList(list, 0)) {
    if (part.startsWith('{')) {
      walkRoute(part, { parent, own: quoted(properties(part).path ?? '')[0] ?? '' }, keys, routes)
      continue
    }
    // `...['a', 'b'].map((path): Route => ({ path, … }))`: one route per listed path.
    const mapped = /^\.\.\.(\[[^\]]*\])\s*\.map\(/.exec(part)
    const object = mapped ? part.indexOf('{', mapped[0].length) : -1
    if (object === -1) continue
    const body = `{${splitList(part, object).join(',')}}`
    for (const own of quoted(mapped[1])) walkRoute(body, { parent, own }, keys, routes)
  }
}

/** The routes that draw a page: path → the module keys of its `moduleGuard` (empty without one). */
function readRoutes() {
  const routes = new Map()
  let text
  try {
    text = stripComments(read(ROUTES_FILE))
  } catch (error) {
    problem(`${ROUTES_FILE}: cannot be read (${error.code ?? error.message})`)
    return routes
  }
  const start = /export const routes\s*:\s*Routes\s*=\s*\[/.exec(text)
  if (!start) {
    problem(`${ROUTES_FILE}: no \`export const routes: Routes = [\``)
    return routes
  }
  walkRoutes(text.slice(start.index + start[0].length - 1), '', [], routes)
  return routes
}

// --- guide pages ----------------------------------------------------------------------------------------------------

function readHeader(file, lines, end) {
  const header = {}
  for (const line of lines.slice(1, end)) {
    const found = /^([A-Za-z]+): (.+)$/.exec(line)
    try {
      header[found[1]] = JSON.parse(found[2])
    } catch {
      problem(`${file}: a header line is not \`key: <JSON>\`: ${line}`)
      return null
    }
  }
  return header
}

function checkHeader(file, name, header) {
  const missing = PAGE_KEYS.filter(key => !Object.hasOwn(header, key))
  if (missing.length > 0) {
    problem(`${file}: missing key ${missing.join(', ')}`)
    return false
  }
  for (const key of Object.keys(header).filter(key => !PAGE_KEYS.includes(key))) problem(`${file}: unknown key ${key}`)
  const bad = [
    header.id !== name && 'id differs from the file name',
    (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > MAX_ID) && `id is not lower-case with dashes, at most ${MAX_ID}`,
    !isText(header.title) && 'title is not a text',
    !AREAS.includes(header.area) && `area is not one of ${AREAS.join(', ')}`,
    !isList(header.routes) && 'routes is not a list of texts',
    header.query !== null && !isText(header.query) && 'query is not null or a text',
    !(isList(header.modules) && header.modules.every(key => moduleKeys.includes(key))) &&
      `modules is not a list of ${moduleKeys.join(', ')}`,
    !(isList(header.roles) && header.roles.every(role => ROLES.includes(role))) && `roles is not a list of ${ROLES.join(', ')}`,
    !isList(header.processes) && 'processes is not a list of texts',
    ![1, 2, 3].includes(header.priority) && 'priority is not 1, 2 or 3',
    typeof header.live !== 'boolean' && 'live is not true or false',
  ].filter(Boolean)
  for (const text of bad) problem(`${file}: ${text}`)
  return bad.length === 0
}

function checkStep(file, step, index) {
  const where = `${file}: step ${index + 1}`
  if (!step || typeof step !== 'object') {
    problem(`${where}: is not an object`)
    return
  }
  for (const key of Object.keys(step).filter(key => !STEP_KEYS.includes(key))) problem(`${where}: unknown key ${key}`)
  if (step.anchor !== null && !isText(step.anchor)) problem(`${where}: anchor is not null or a name`)
  if (index === 0 && step.anchor !== null) problem(`${where}: the first step has anchor null`)
  if (!isText(step.title)) problem(`${where}: no title`)
  else if (step.title.trim().split(/\s+/).length > MAX_TITLE_WORDS) problem(`${where}: the title is over ${MAX_TITLE_WORDS} words`)
  if (!isText(step.text)) problem(`${where}: no text`)
  else if ([...step.text].length > MAX_TEXT) problem(`${where}: the text is over ${MAX_TEXT} characters`)
  if (step.side !== undefined && !['top', 'bottom'].includes(step.side)) problem(`${where}: side is not top or bottom`)
  if (step.ownerOnly !== undefined && typeof step.ownerOnly !== 'boolean') problem(`${where}: ownerOnly is not true or false`)
  if (step.module !== undefined && !moduleKeys.includes(step.module)) problem(`${where}: module is not a module key`)
}

/** The tour of a page body: the object of its json block, or null for `No tour: <why>`. */
function readTour(file, body) {
  const section = /^## Tour[ \t]*\n([\s\S]*?)(?=\n## |$(?![\s\S]))/m.exec(body)?.[1].trim()
  if (section === undefined) {
    problem(`${file}: no "## Tour" section`)
    return null
  }
  if (/^No tour: \S/.test(section)) return null
  const block = /^```json\n([\s\S]*?)\n```$/.exec(section)
  if (!block) {
    problem(`${file}: the tour is not one json block or a "No tour: <why>" line`)
    return null
  }
  let tour
  try {
    tour = JSON.parse(block[1])
  } catch (error) {
    problem(`${file}: the tour cannot be read as JSON (${error.message})`)
    return null
  }
  if (!tour || !Array.isArray(tour.steps) || tour.steps.length === 0) {
    problem(`${file}: the tour has no steps`)
    return null
  }
  for (const key of Object.keys(tour).filter(key => !TOUR_KEYS.includes(key))) problem(`${file}: unknown tour key ${key}`)
  if (tour.steps.length > MAX_STEPS) problem(`${file}: the tour has over ${MAX_STEPS} steps`)
  tour.steps.forEach((step, index) => checkStep(file, step, index))
  if (!isText(tour.readyAnchor) || !tour.steps.some(step => step?.anchor === tour.readyAnchor)) {
    problem(`${file}: readyAnchor is no step's anchor`)
  }
  if (tour.routes !== undefined && !isList(tour.routes)) problem(`${file}: the tour's routes is not a list of texts`)
  if (tour.notWithQuery !== undefined && !isText(tour.notWithQuery)) problem(`${file}: notWithQuery is not a text`)
  return tour
}

function readPages() {
  let names = []
  try {
    names = fs.readdirSync(at(GUIDE_DIR)).filter(name => name.endsWith('.md') && name !== 'README.md').sort()
  } catch {
    problem(`${GUIDE_DIR}: the folder is missing`)
  }
  const pages = []
  for (const name of names) {
    const file = `${GUIDE_DIR}/${name}`
    const lines = read(file).split('\n')
    const end = lines.indexOf('---', 1)
    if (lines[0] !== '---' || end === -1) {
      problem(`${file}: no header`)
      continue
    }
    const header = readHeader(file, lines, end)
    if (!header || !checkHeader(file, name.slice(0, -'.md'.length), header)) continue
    pages.push({ ...header, file, tour: readTour(file, lines.slice(end + 1).join('\n')) })
  }
  return pages
}

function readExcluded() {
  try {
    const json = JSON.parse(read(EXCLUDED))
    return { routes: json.routes ?? {}, processes: json.processes ?? {} }
  } catch (error) {
    problem(`${EXCLUDED}: cannot be read as JSON (${error.code ?? error.message})`)
    return { routes: {}, processes: {} }
  }
}

// --- checks ---------------------------------------------------------------------------------------------------------

function checkRoutes(routes, pages, excluded) {
  const named = new Set(pages.flatMap(page => page.routes).map(sameIds))
  const skipped = new Set(Object.keys(excluded.routes).map(sameIds))
  for (const route of routes.keys()) {
    if (!named.has(route) && !skipped.has(route)) {
      problem(`${route}: the route is in no guide page and not in ${EXCLUDED}`)
    }
  }
  for (const page of pages) {
    for (const route of page.routes) {
      const keys = routes.get(sameIds(route))
      if (!keys) problem(`${page.file}: the route ${route} does not exist`)
      else if (keys.length > 0 && [...keys].sort().join() !== [...page.modules].sort().join()) {
        problem(`${page.file}: modules differ from the guard of ${route} (${keys.join(', ')})`)
      }
    }
    for (const route of page.tour?.routes ?? []) {
      if (!page.routes.includes(route)) problem(`${page.file}: the tour's route ${route} is not a route of the page`)
    }
  }
}

function checkProcesses(pages, excluded) {
  let ids = []
  try {
    ids = fs.readdirSync(at(PROCESS_DIR)).map(name => /^(P\d+)-.*\.md$/.exec(name)?.[1]).filter(Boolean)
  } catch {
    problem(`${PROCESS_DIR}: the folder is missing`)
  }
  for (const page of pages) {
    for (const id of page.processes.filter(id => !ids.includes(id))) problem(`${page.file}: unknown process id ${id}`)
  }
  const named = new Set(pages.flatMap(page => page.processes))
  for (const id of ids.filter(id => !named.has(id) && !Object.hasOwn(excluded.processes, id))) {
    problem(`${id}: the process is named by no guide page and not in ${EXCLUDED}`)
  }
}

/** How often each `data-tour="…"` stands in the templates. */
function countAnchors() {
  const counts = new Map()
  let files = []
  try {
    files = fs.readdirSync(at(TEMPLATES_DIR), { recursive: true }).filter(name => name.endsWith('.html'))
  } catch {
    problem(`${TEMPLATES_DIR}: the folder is missing`)
  }
  for (const name of files) {
    const text = read(`${TEMPLATES_DIR}/${name}`).replace(/<!--[\s\S]*?-->/g, '')
    for (const found of text.matchAll(/(?<![\w.\]-])data-tour="([^"]*)"/g)) {
      counts.set(found[1], (counts.get(found[1]) ?? 0) + 1)
    }
  }
  return counts
}

function checkAnchors(pages) {
  const counts = countAnchors()
  for (const page of pages.filter(page => page.live && page.tour)) {
    for (const { anchor } of page.tour.steps.filter(step => isText(step?.anchor))) {
      const count = counts.get(anchor) ?? 0
      if (count !== 1) problem(`${page.file}: data-tour="${anchor}" stands ${count} times in the templates, not once`)
    }
  }
}

// --- the tours file -------------------------------------------------------------------------------------------------

const isEmpty = value => value === undefined || value === null || value === false || value === ''
  || (Array.isArray(value) && value.length === 0)
const compact = object => Object.fromEntries(Object.entries(object).filter(([, value]) => !isEmpty(value)))

function toursText(pages) {
  const tours = pages
    .filter(page => page.live && page.tour)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map(({ id, routes, query, modules, tour }) => ({
      // `anchor` stays when it is null: it is what makes a step a box in the middle.
      ...compact({
        id,
        routes: tour.routes ?? routes,
        query,
        notWithQuery: tour.notWithQuery,
        modules,
        readyAnchor: tour.readyAnchor,
      }),
      steps: tour.steps.map(({ anchor, title, text, side, ownerOnly, module }) => (
        { anchor, ...compact({ title, text, side, ownerOnly, module }) }
      )),
    }))
  return `${JSON.stringify(tours, null, 2)}\n`
}

// --- run ------------------------------------------------------------------------------------------------------------

const routes = readRoutes()
const pages = readPages()
const excluded = readExcluded()
checkRoutes(routes, pages, excluded)
checkProcesses(pages, excluded)
checkAnchors(pages)

const written = toursText(pages)
if (isWrite && problems.length === 0) {
  fs.mkdirSync(path.dirname(at(TOURS_FILE)), { recursive: true })
  fs.writeFileSync(at(TOURS_FILE), written)
} else if (!isWrite && (!fs.existsSync(at(TOURS_FILE)) || read(TOURS_FILE) !== written)) {
  problem(`${TOURS_FILE}: outdated — run \`node scripts/app-guide.mjs --write\``)
}

if (problems.length > 0) {
  for (const text of problems) console.log(`GUIDE: ${text}`)
  process.exitCode = 1
} else {
  console.log(`GUIDE: ok (${routes.size} routes, ${pages.length} pages, ${pages.filter(p => p.live && p.tour).length} live tours)`)
}

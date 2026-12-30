// Plan 1033: the check of the guide pages against the routes, the process book, the templates and the tours file,
// on temporary trees (`--root`), and once on the repository itself.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCRIPT = path.join(REPO, 'scripts', 'app-guide.mjs')
const TOURS = 'public/assets/data/tours.he.json'

const ROUTES = `
export const routes: Routes = [
  // A comment with a { brace and a 'quote
  { path: 'home', component: Home },
  {
    path: 'box',
    canActivate: [authGuard, moduleGuard(['events'])],
    children: [
      { path: '', redirectTo: 'list', pathMatch: 'full' },
      { path: 'list', loadComponent: () => import('./list').then(m => m.List) },
    ],
  },
  ...['units', 'units/:unitId'].map((path): Route => ({ path, component: Units })),
  { path: 'q/:token', children: [] },
  { path: '**', redirectTo: 'home' },
]
`

const steps = () => [
  { anchor: null, on: 'a.html:1 whole screen', title: 'Welcome', text: 'What the screen is for.' },
  { anchor: 'home-go', on: 'a.html:2 button', title: 'Go', text: 'Press to go.', side: 'bottom', ownerOnly: true },
]

const page = (id, fields = {}, tour = null) => {
  const all = {
    id, title: id, area: 'shell', routes: [], query: null, modules: [], roles: ['owner'], processes: [], priority: 1,
    live: false, ...fields,
  }
  const header = Object.entries(all).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
  const block = tour ? `\`\`\`json\n${JSON.stringify(tour)}\n\`\`\`` : 'No tour: nothing to explain.'
  return `---\n${header.join('\n')}\n---\n# ${id}\n\nText.\n\n## Tour\n\n${block}\n`
}

const home = (fields = {}, tour = {}) =>
  page('home', { routes: ['/home'], processes: ['P01'], live: true, ...fields }, { readyAnchor: 'home-go', steps: steps(), ...tour })

const complete = () => ({
  'src/app/app.routes.ts': ROUTES,
  'src/app/a.html': '<!-- data-tour="home-go" -->\n<button data-tour="home-go"></button>\n',
  'docs/app-guide/README.md': '# Guide\n',
  'docs/app-guide/excluded.json': JSON.stringify({ routes: {}, processes: { P02: 'no screen' } }),
  'docs/app-guide/home.md': home(),
  'docs/app-guide/box.md': page('box', { routes: ['/box/list'], modules: ['events'] }),
  'docs/app-guide/units.md': page('units', { routes: ['/units', '/units/:id'], modules: ['tables'] }),
  'docs/operator/processes/P01-one.md': 'x',
  'docs/operator/processes/P02-two.md': 'x',
})

function run(root, ...args) {
  return spawnSync(process.execPath, [SCRIPT, `--root=${root}`, ...args], { encoding: 'utf8' })
}

/** A tree of the files, with the tours file written from it (when it can be). */
function tree(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-guide-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  return root
}

/** Writes the tours file of the good tree, then changes files: what a later edit would break. */
function broken(t, changes) {
  const root = tree(t, complete())
  const written = run(root, '--write')
  assert.equal(written.status, 0, written.stdout + written.stderr)
  for (const [file, text] of Object.entries(changes)) fs.writeFileSync(path.join(root, file), text)
  return run(root, '--check')
}

function fails(t, changes, message) {
  const result = broken(t, changes)
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.match(result.stdout, message)
}

test('a good tree passes, and only the live pages are written', t => {
  const result = broken(t, {})
  assert.equal(result.status, 0, result.stdout)
  const root = tree(t, complete())
  run(root, '--write')
  const tours = JSON.parse(fs.readFileSync(path.join(root, TOURS), 'utf8'))
  assert.deepEqual(tours, [{
    id: 'home',
    routes: ['/home'],
    readyAnchor: 'home-go',
    steps: [
      { anchor: null, title: 'Welcome', text: 'What the screen is for.' },
      { anchor: 'home-go', title: 'Go', text: 'Press to go.', side: 'bottom', ownerOnly: true },
    ],
  }])
})

test("a tour's own routes come before the page's", t => {
  const root = tree(t, { ...complete(), 'docs/app-guide/home.md': home({ routes: ['/home', '/units'] }, { routes: ['/units'] }) })
  assert.equal(run(root, '--write').status, 0)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, TOURS), 'utf8'))[0].routes, ['/units'])
})

test('a route without a page fails', t => {
  fails(t, { 'docs/app-guide/box.md': page('box', { routes: [] }) }, /\/box\/list: the route is in no guide page/)
})

test('a page that names a route that does not exist fails', t => {
  fails(t, { 'docs/app-guide/box.md': page('box', { routes: ['/box/list', '/box'], modules: ['events'] }) },
    /the route \/box does not exist/)
})

test('an unknown process id fails', t => {
  fails(t, { 'docs/app-guide/box.md': page('box', { routes: ['/box/list'], modules: ['events'], processes: ['P99'] }) },
    /unknown process id P99/)
})

test('a process no page names fails', t => {
  fails(t, { 'docs/app-guide/excluded.json': JSON.stringify({ routes: {}, processes: {} }) },
    /P02: the process is named by no guide page/)
})

test("a module that does not match the route's guard fails", t => {
  fails(t, { 'docs/app-guide/box.md': page('box', { routes: ['/box/list'], modules: ['tables'] }) },
    /modules differ from the guard of \/box\/list/)
})

test('a live tour whose anchor is missing fails', t => {
  fails(t, { 'src/app/a.html': '<button></button>\n' }, /data-tour="home-go" stands 0 times/)
})

test('a live tour whose anchor stands twice fails', t => {
  fails(t, { 'src/app/b.html': '<button data-tour="home-go"></button>\n' }, /data-tour="home-go" stands 2 times/)
})

test('a text over 90 characters fails', t => {
  const long = [steps()[0], { ...steps()[1], text: 'x'.repeat(91) }]
  fails(t, { 'docs/app-guide/home.md': home({}, { steps: long }) }, /step 2: the text is over 90 characters/)
})

test('a title over 4 words fails', t => {
  const long = [steps()[0], { ...steps()[1], title: 'one two three four five' }]
  fails(t, { 'docs/app-guide/home.md': home({}, { steps: long }) }, /step 2: the title is over 4 words/)
})

test('more than 5 steps fail', t => {
  const many = [...steps(), ...Array.from({ length: 4 }, () => steps()[0])]
  fails(t, { 'docs/app-guide/home.md': home({}, { steps: many }) }, /the tour has over 5 steps/)
})

test('a readyAnchor that is no step fails', t => {
  fails(t, { 'docs/app-guide/home.md': home({}, { readyAnchor: 'other' }) }, /readyAnchor is no step's anchor/)
})

test('a misspelled header or tour key fails', t => {
  fails(t, { 'docs/app-guide/home.md': home({ querry: 'tab=x' }) }, /home\.md: unknown key querry/)
  fails(t, { 'docs/app-guide/home.md': home({}, { notWithQuerry: 'tab' }) }, /unknown tour key notWithQuerry/)
})

test('a module that is no module key fails', t => {
  const typo = [steps()[0], { ...steps()[1], module: 'evnts' }]
  fails(t, { 'docs/app-guide/home.md': home({}, { steps: typo }) }, /step 2: module is not a module key/)
  fails(t, { 'docs/app-guide/units.md': page('units', { routes: ['/units', '/units/:id'], modules: ['extra'] }) },
    /units\.md: modules is not a list of/)
})

test('an outdated tours file fails', t => {
  fails(t, { [TOURS]: '[]\n' }, /tours\.he\.json: outdated/)
})

test('the repository itself passes', () => {
  const result = run(REPO, '--check')
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

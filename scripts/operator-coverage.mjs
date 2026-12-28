#!/usr/bin/env node
// Plan 1016: every action the operator assistant may do has a skill (or a written reason why not yet) and a
// process page, and the skills, the pages, the pending list and the index agree with each other.
//   node scripts/operator-coverage.mjs [--root=<dir>] [--write-index]
// Reads the header lines itself, not through server/operator/skills.js: it must run before the schemas are built.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const rootArg = args.find(a => a.startsWith('--root='))
const root = rootArg
  ? path.resolve(rootArg.slice('--root='.length))
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const PAGES_DIR = 'docs/operator/processes'
const SKILLS_DIR = 'server/operator/skills'
const PENDING = 'docs/operator/coverage-pending.json'
const README = `${PAGES_DIR}/README.md`
const PAGE_KEYS = ['id', 'title', 'area', 'actions', 'entities', 'routes', 'risk', 'skill']
const LIST_KEYS = ['actions', 'entities', 'routes']
const RISKS = ['R', 'S', 'D', 'N']
const INDEX_START = '<!-- index:start -->'
const INDEX_END = '<!-- index:end -->'

const problems = []
const problem = text => problems.push(text)
const at = file => path.join(root, file)
const read = file => fs.readFileSync(at(file), 'utf8').replace(/\r\n?/g, '\n')

function readJson(file) {
  try {
    return JSON.parse(read(file))
  } catch (error) {
    problem(`${file}: cannot be read as JSON (${error.code ?? error.message})`)
    return null
  }
}

function listDir(dir) {
  try {
    return fs.readdirSync(at(dir)).filter(name => name.endsWith('.md')).sort()
  } catch {
    problem(`${dir}: the folder is missing`)
    return []
  }
}

/** The `key: <JSON>` lines between two `---` lines, and the body; `null` after a problem line. */
function parseFile(file) {
  const lines = read(file).split('\n')
  const end = lines.indexOf('---', 1)
  if (lines[0] !== '---' || end === -1) {
    problem(`${file}: no header`)
    return null
  }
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
  return { header, body: lines.slice(end + 1).join('\n').trim() }
}

const isList = value => Array.isArray(value) && value.every(one => typeof one === 'string')

function readSkills() {
  const skills = new Map()
  for (const name of listDir(SKILLS_DIR)) {
    const file = `${SKILLS_DIR}/${name}`
    const parsed = parseFile(file)
    if (!parsed) continue
    const { actions, processes } = parsed.header
    if (!isList(processes) || processes.length === 0) problem(`${file}: the skill names no pages (processes)`)
    if (!isList(actions)) problem(`${file}: actions is not a list`)
    skills.set(name.slice(0, -'.md'.length), {
      actions: isList(actions) ? actions : [],
      processes: isList(processes) ? processes : [],
    })
  }
  return skills
}

function readPages(actionIds) {
  const pages = new Map()
  for (const name of listDir(PAGES_DIR)) {
    if (name === 'README.md' || name === '00-rules.md') continue
    const file = `${PAGES_DIR}/${name}`
    const named = /^(P\d\d)-[a-z0-9]+(-[a-z0-9]+)*\.md$/.exec(name)
    if (!named) {
      problem(`${file}: the file name is not P<two digits>-<slug>.md`)
      continue
    }
    const parsed = parseFile(file)
    if (!parsed) continue
    const { header, body } = parsed
    const missing = PAGE_KEYS.filter(key => !Object.hasOwn(header, key))
    if (missing.length > 0) {
      problem(`${file}: missing key ${missing.join(', ')}`)
      continue
    }
    const { id, actions, risk } = header
    if (id !== named[1]) problem(`${file}: id ${JSON.stringify(id)} differs from the file name`)
    for (const key of LIST_KEYS) {
      if (!isList(header[key])) problem(`${file}: ${key} is not a list of texts`)
    }
    for (const action of isList(actions) ? actions : []) {
      if (!actionIds.has(action)) problem(`${file}: unknown action id ${action}`)
    }
    if (!RISKS.includes(risk)) problem(`${file}: risk is not one of ${RISKS.join(', ')}`)
    if (!body.startsWith(`# ${id} `)) problem(`${file}: the body does not start with "# ${id} "`)
    if (pages.has(id)) {
      problem(`${file}: repeated id ${id} (also ${pages.get(id).name})`)
      continue
    }
    pages.set(id, { ...header, actions: isList(actions) ? actions : [], name, file })
  }
  return new Map([...pages].sort(([a], [b]) => String(a).localeCompare(String(b))))
}

function checkLinks(skills, pages) {
  for (const page of pages.values()) {
    const owners = [...skills].filter(([, skill]) => skill.actions.some(a => page.actions.includes(a))).map(([id]) => id)
    if (page.skill === null) {
      if (owners.length > 0) problem(`${page.file}: skill is null but the skill ${owners[0]} lists its actions`)
      continue
    }
    const skill = skills.get(page.skill)
    if (!skill) {
      problem(`${page.file}: skill ${page.skill} has no skill file`)
      continue
    }
    if (!skill.processes.includes(page.id)) problem(`${page.file}: the skill ${page.skill} does not list ${page.id}`)
    if (!owners.includes(page.skill)) problem(`${page.file}: the skill ${page.skill} lists none of its actions`)
  }
  for (const [id, skill] of skills) {
    for (const pageId of skill.processes) {
      const page = pages.get(pageId)
      const file = `${SKILLS_DIR}/${id}.md`
      if (!page) problem(`${file}: processes names ${pageId}, which has no page`)
      else if (page.skill !== id) problem(`${file}: processes lists ${pageId}, whose skill is ${page.skill}`)
    }
  }
}

function checkCoverage(actions, skills, pages, pending) {
  const skillOf = id => [...skills].find(([, skill]) => skill.actions.includes(id))?.[0]
  for (const [id, skill] of skills) {
    for (const action of skill.actions) {
      if (!actions.has(action)) problem(`${SKILLS_DIR}/${id}.md: unknown action id ${action}`)
    }
  }
  for (const [id, mode] of actions) {
    if (mode === 'off') continue
    if (!skillOf(id) && !Object.hasOwn(pending, id)) problem(`no skill for ${id}`)
    if (![...pages.values()].some(page => page.actions.includes(id))) problem(`no process page for ${id}`)
  }
  for (const [id, reason] of Object.entries(pending)) {
    const skill = skillOf(id)
    const stale = !actions.has(id) ? 'unknown' : actions.get(id) === 'off' ? 'off' : skill ? `has skill ${skill}` : null
    if (stale) problem(`pending ${id} is stale (${stale})`)
    if (typeof reason !== 'string' || reason.trim() === '') problem(`pending ${id} has no reason`)
  }
}

function indexTable(pages) {
  const cell = text => String(text).replaceAll('|', '\\|')
  const rows = [...pages.values()].map(page => {
    const skill = page.skill ? `[${page.skill}](../../../${SKILLS_DIR}/${page.skill}.md)` : '—'
    const actions = page.actions.join(', ') || '—'
    return `| [${page.id}](${page.name}) | ${cell(page.title)} | ${cell(page.area)} | ${actions} | ${skill} | ${page.risk} |`
  })
  return ['| Id | Title | Area | Actions | Skill | Risk |', '| --- | --- | --- | --- | --- | --- |', ...rows].join('\n')
}

/** Rewrites only what is between the two marker comments; adds them at the end when they are not there. */
function writeIndex(pages) {
  const text = fs.existsSync(at(README)) ? read(README) : '# Process pages\n'
  const block = `${INDEX_START}\n${indexTable(pages)}\n${INDEX_END}`
  const start = text.indexOf(INDEX_START)
  const end = text.indexOf(INDEX_END)
  const next = start !== -1 && end > start
    ? text.slice(0, start) + block + text.slice(end + INDEX_END.length)
    : `${text.trimEnd()}\n\n${block}\n`
  if (next !== text) fs.writeFileSync(at(README), next)
}

function checkIndex(pages) {
  if (!fs.existsSync(at(README))) {
    problem(`${README}: missing`)
    return
  }
  const text = read(README)
  for (const page of pages.values()) {
    if (!text.includes(`](${page.name})`)) problem(`${README}: no link to ${page.name}`)
  }
}

const rows = readJson('server/operator/actions.json')
const actions = new Map((Array.isArray(rows) ? rows : []).map(row => [row.id, row.mode]))
const pendingJson = readJson(PENDING)
const pending = pendingJson && typeof pendingJson === 'object' && !Array.isArray(pendingJson) ? pendingJson : {}
const skills = readSkills()
const pages = readPages(actions)
if (args.includes('--write-index')) writeIndex(pages)
checkLinks(skills, pages)
checkCoverage(actions, skills, pages, pending)
checkIndex(pages)

if (problems.length > 0) {
  for (const text of problems) console.log(`COVERAGE: ${text}`)
  process.exitCode = 1
} else {
  console.log(`COVERAGE: ok (${actions.size} actions, ${skills.size} skills, ${pages.size} pages, `
    + `${Object.keys(pending).length} pending)`)
}

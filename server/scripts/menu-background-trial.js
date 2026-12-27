'use strict'
/**
 * Plan 773: tries the text removal on one menu picture with the REAL models, through the same server code as
 * POST /api/v1/ai/menu-design/from-image. It writes the cleaned picture and the design JSON into a new folder in the OS
 * temp folder and prints their paths. No database is needed and nothing is stored anywhere else.
 *
 * Usage (needs AI_API_KEY or GEMINI_API_KEY in server/.env or the environment; the image model is paid per picture):
 *   node server/scripts/menu-background-trial.js <picture.jpg|png|webp>
 *
 * Build the shared schemas first (`pnpm run build:schemas`) when server/generated is missing.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env'), quiet: true })

const { callAi } = require('../services/ai/ai-client')
const { hasAiKey } = require('../services/ai/provider-config')
const { designFromMenuPicture } = require('../utils/menu-design-ai')

const MIME_BY_EXTENSION = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
const EXTENSION_BY_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png' }
/** The app shrinks a bigger picture in the browser; the script sends the file as it is, up to this size. */
const MAX_FILE_BYTES = 10 * 1024 * 1024

/** The server's log lines on the console: event names and codes only, never a request body. */
const log = Object.fromEntries(['info', 'warn', 'error'].map(level => [level, entry => {
  const { err: _err, ...shown } = entry
  console.error(level, JSON.stringify(shown))
}]))

const ask = (step, request) => callAi({
  request,
  timeoutMs: step === 'clean' ? 90000 : 45000,
  log,
  eventPrefix: 'ai.menu_design_background',
  ...(step === 'clean' ? { imageAllowed: true /* run by hand on purpose */ } : { needsMedia: 'image' }),
  usage: { businessId: '__platform__', feature: 'menu_design_background' },
})

function fail(message) {
  console.error(message)
  process.exitCode = 1
}

async function main(file) {
  if (!file) return fail('Usage: node server/scripts/menu-background-trial.js <picture.jpg|png|webp>')
  const mimeType = MIME_BY_EXTENSION[path.extname(file).toLowerCase()]
  if (!mimeType) return fail('The picture must be a .jpg, .png or .webp file.')
  if (!fs.existsSync(file)) return fail(`No such file: ${file}`)
  if (fs.statSync(file).size > MAX_FILE_BYTES) return fail('The picture is over 10 MB; choose a smaller one.')
  if (!hasAiKey()) return fail('AI_API_KEY is not set (server/.env or environment). Nothing sent.')

  const made = await designFromMenuPicture({ mimeType, data: fs.readFileSync(file).toString('base64') }, ask)
  if (made.failure) return fail(`The picture call failed: ${JSON.stringify(made.failure)}`)
  if (!made.image) return fail('The model answered without a picture (the app shows NO_IMAGE here).')

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'menu-background-'))
  const picturePath = path.join(folder, `background.${EXTENSION_BY_MIME[made.image.mimeType]}`)
  const draftPath = path.join(folder, 'design.json')
  fs.writeFileSync(picturePath, Buffer.from(made.image.base64, 'base64'))
  fs.writeFileSync(draftPath, `${JSON.stringify(made.draft, null, 2)}\n`)
  console.log(`picture: ${picturePath}`)
  console.log(`design: ${draftPath}`)
  if (!made.lookRead) console.log('note: the colors and fonts could not be read; the design has the base ones.')
}

main(process.argv[2]).catch(err => fail(err?.message ?? String(err)))

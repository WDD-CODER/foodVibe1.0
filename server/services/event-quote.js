'use strict'
/**
 * Plan 829: the client price quote of one event. `buildQuote` checks what the browser sends against the stored event and
 * its own arithmetic, numbers the version and returns the immutable document; `renderQuoteHtml` draws the client's page
 * (the same HTML is the PDF); `quoteEmail` is the fixed Hebrew email. A quote never carries a cost, profit, margin,
 * supplier or recipe detail: the snapshot schema is strict and the document draws only snapshot fields.
 */
const mongoose = require('mongoose')
const { eventQuoteInputSchema } = require('../generated/schemas/entities/event-quote.schema')
const { newPublicToken } = require('../utils/public-token')
const { newId } = require('../utils/id')
const { embedFonts } = require('./menu-pdf/fonts')

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100
const fail = (status, error) => ({ ok: false, status, error })
const quotes = () => mongoose.connection.db.collection('eventQuotes')

/** Today in Jerusalem as YYYY-MM-DD. */
function jerusalemDay(ms) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
}

function addDays(day, days) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** The figures of a quote from its guests, price and VAT rate (the browser uses the same formulas). */
function figuresOf(guestCount, pricePerGuest, vatRatePct) {
  const total = round2(guestCount * pricePerGuest)
  const vatAmount = round2(total - total / (1 + vatRatePct / 100))
  return { total, vatAmount, netTotal: round2(total - vatAmount) }
}

/** The business's front-desk phone and address as one line, or '' when it has neither. */
function defaultContactLine(profile) {
  const part = v => (typeof v === 'string' ? v.trim() : '')
  return [part(profile?.phone), part(profile?.address)].filter(Boolean).join(' · ').slice(0, 120)
}

/** A PDF file name from the event name and the version: no forbidden characters, the name part at most 80 characters. */
function quoteFileName(eventName, version) {
  const clean = String(eventName ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .trim()
  return `${clean ? `${clean} - ` : ''}הצעה ${version}.pdf`
}

function isDuplicateKey(err) {
  return err && (err.code === 11000 || err.code === 11001)
}

/**
 * @returns {Promise<{ ok: true, doc: object } | { ok: false, status: number, error: string }>} the stored document, or why not
 */
async function buildQuote({ event, business, profile, input, actor, now }) {
  const parsed = eventQuoteInputSchema.safeParse(input)
  if (!parsed.success) return fail(400, 'INVALID_QUOTE')
  const data = parsed.data
  if (data.guestCount !== event.guestCount) return fail(409, 'EVENT_CHANGED')
  if (typeof event.pricePerGuest === 'number' && data.pricePerGuest !== event.pricePerGuest) return fail(409, 'EVENT_CHANGED')
  const figures = figuresOf(data.guestCount, data.pricePerGuest, data.vatRatePct)
  if (data.total !== figures.total || data.vatAmount !== figures.vatAmount || data.netTotal !== figures.netTotal) return fail(400, 'BAD_FIGURES')

  const { validityDays, ...rest } = data
  const snapshot = { ...rest, businessName: String(business?.name ?? '').slice(0, 200), validUntil: addDays(jerusalemDay(now), validityDays) }
  const clientName = String(rest.clientName ?? event.clientName ?? '').trim().slice(0, 200)
  if (clientName) snapshot.clientName = clientName
  else delete snapshot.clientName
  if (!snapshot.contactLine) {
    const line = defaultContactLine(profile)
    if (line) snapshot.contactLine = line
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const last = await quotes().find({ businessId: event.businessId, eventId: event._id }).sort({ version: -1 }).limit(1).next()
    const doc = {
      _id: newId(),
      businessId: event.businessId,
      eventId: event._id,
      version: (last?.version ?? 0) + 1,
      token: newPublicToken(),
      snapshot,
      status: 'active',
      createdAt: now,
      createdBy: actor.userId,
      createdByName: actor.name,
    }
    try {
      await quotes().insertOne(doc)
      return { ok: true, doc }
    } catch (err) {
      if (!isDuplicateKey(err)) throw err
    }
  }
  return fail(409, 'VERSION_CONFLICT')
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ESCAPES[ch])
const multiline = value => esc(value).replace(/\r?\n/g, '<br>')
const money = n => `₪${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function dayLabel(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '')
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : ''
}

const STYLE = `
@page { size: A4; margin: 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Heebo", Arial, sans-serif; color: #1f2933; background: #fff; line-height: 1.5; }
main { max-width: 760px; margin-inline: auto; padding: 24px 16px; }
h1 { font-size: 28px; margin: 0 0 4px; }
h2 { font-size: 18px; margin: 24px 0 8px; border-block-end: 1px solid #d9dee3; padding-block-end: 4px; }
.sub { color: #52606d; margin: 0 0 16px; }
.banner { background: #fff4e5; border: 1px solid #f0b46c; padding: 8px 12px; border-radius: 6px; margin-block-end: 12px; }
ul { margin: 0; padding-inline-start: 20px; }
table { width: 100%; border-collapse: collapse; margin-block-start: 8px; }
td { padding: 6px 0; border-block-end: 1px solid #eceff1; }
td.v { text-align: end; white-space: nowrap; }
tr.grand td { font-weight: 700; font-size: 20px; border-block-end: 2px solid #1f2933; }
footer { margin-block-start: 32px; color: #52606d; font-size: 14px; }
`

/**
 * One complete HTML document of the quote. `fonts: 'embedded'` puts the Heebo font inside it (the PDF and the page).
 * @param {object} doc the stored quote
 * @param {{ fonts?: 'embedded', newerExists?: boolean, today?: string }} [options]
 */
function renderQuoteHtml(doc, { fonts, newerExists = false, today = jerusalemDay(Date.now()) } = {}) {
  const s = doc.snapshot
  const banners = []
  if (s.validUntil < today) banners.push('ההצעה פגה תוקף')
  if (newerExists) banners.push(`קיימת גרסה חדשה יותר של ההצעה — פנו אל ${esc(s.businessName)}`)
  const meta = [s.eventType, s.eventDate ? dayLabel(s.eventDate) : '', s.venueName].filter(Boolean).map(esc).join(' · ')
  const sections = s.sections
    .map(sec => `${String(sec.title ?? '').trim() ? `<h2>${esc(sec.title)}</h2>` : ''}<ul>${sec.dishes.map(d => `<li>${esc(d)}</li>`).join('')}</ul>`)
    .join('')
  const rows = [
    `<tr><td>מחיר לסועד (כולל מע״מ)</td><td class="v">${money(s.pricePerGuest)}</td></tr>`,
    `<tr><td>מספר סועדים</td><td class="v">${s.guestCount}</td></tr>`,
  ]
  if (s.vatRatePct > 0) {
    rows.push(`<tr><td>סה״כ לפני מע״מ</td><td class="v">${money(s.netTotal)}</td></tr>`)
    rows.push(`<tr><td>מע״מ (${esc(s.vatRatePct)}%)</td><td class="v">${money(s.vatAmount)}</td></tr>`)
  }
  rows.push(`<tr class="grand"><td>סה״כ לתשלום</td><td class="v">${money(s.total)}</td></tr>`)
  const blocks = []
  if (s.inclusions) blocks.push(`<h2>מה כלול</h2><p>${multiline(s.inclusions)}</p>`)
  if (s.paymentTerms) blocks.push(`<h2>תנאי תשלום</h2><p>${multiline(s.paymentTerms)}</p>`)
  if (s.note) blocks.push(`<h2>הערה</h2><p>${multiline(s.note)}</p>`)
  const html = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(s.businessName)} — הצעת מחיר</title>
<style>${STYLE}</style>
</head>
<body>
<main>
${banners.map(b => `<div class="banner">${b}</div>`).join('\n')}
<h1>${esc(s.businessName)}</h1>
<p class="sub">הצעת מחיר${s.clientName ? ` ל${esc(s.clientName)}` : ''} · ${esc(s.eventName)}${meta ? `<br>${meta}` : ''}</p>
${sections}
<h2>המחיר</h2>
<table>${rows.join('')}</table>
${blocks.join('\n')}
<footer>ההצעה בתוקף עד ${esc(dayLabel(s.validUntil))}${s.contactLine ? `<br>${esc(s.contactLine)}` : ''}</footer>
</main>
</body>
</html>`
  return fonts === 'embedded' ? embedFonts(html) : html
}

/** The fixed Hebrew email: the link only, never a price. */
function quoteEmail(doc, link) {
  const name = doc.snapshot.businessName
  const intro = 'מצורפת הצעת המחיר לאירוע שלך. אפשר לצפות בה ולהוריד אותה כאן:'
  return {
    subject: `הצעת מחיר מ-${name}`,
    html: `<div dir="rtl"><p>${esc(intro)}</p><p><a href="${esc(link)}">${esc(link)}</a></p></div>`,
    text: `${intro}\n${link}`,
  }
}

module.exports = { quoteFileName, buildQuote, renderQuoteHtml, quoteEmail, figuresOf, jerusalemDay }

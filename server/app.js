require('node:dns').setServers(['8.8.8.8', '8.8.4.4']);
const { loadServerEnv, targetFromEnv } = require('./utils/db-target');
loadServerEnv(targetFromEnv());
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const crypto = require('node:crypto');
const pinoHttp = require('pino-http');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const authRouter = require('./routes/auth');
const genericRouter = require('./routes/generic');
const aiRouter = require('./routes/ai')
const adminRouter = require('./routes/admin');
const businessRouter = require('./routes/business');
const statsRouter = require('./routes/stats');
const eventsRouter = require('./routes/events');
const { ownerRouter: eventQuotesRouter, pageRouter: quotePageRouter } = require('./routes/event-quotes');
const requestsRouter = require('./routes/requests');
const clientsRouter = require('./routes/clients');
const knowledgeRouter = require('./routes/knowledge');
const bookingsRouter = require('./routes/bookings');
const productImportRouter = require('./routes/product-import');
const customerImportRouter = require('./routes/customer-import');
const priceHistoryRouter = require('./routes/price-history');
const filesRouter = require('./routes/files');
const accessRouter = require('./routes/access');
const notificationsRouter = require('./routes/notifications');
const geocodeRouter = require('./routes/geocode');
const stockRouter = require('./routes/stock');
const wasteRouter = require('./routes/waste');
const receivingRouter = require('./routes/receiving');
const purchaseOrdersRouter = require('./routes/purchase-orders');
const diagRouter = require('./routes/diag');
const monthPlansRouter = require('./routes/month-plans');
const salesDaysRouter = require('./routes/sales-days');
const prepSheetsRouter = require('./routes/prep-sheets');
const dailyPrepRouter = require('./routes/daily-prep');
const adminLearningRouter = require('./routes/admin-learning');
const adminKitchensRouter = require('./routes/admin-kitchens');
const floorPlanRouter = require('./routes/floor-plan');
const waitlistRouter = require('./routes/waitlist');
const conversationsRouter = require('./routes/conversations');
const assistantRunsRouter = require('./routes/assistant-runs');
const simRouter = require('./routes/sim');
const menuDesignRouter = require('./routes/menu-design');
const logRouter = require('./routes/log');
const monitorRouter = require('./routes/monitor');
const supportRouter = require('./routes/support'); // Plan 840
const liveRouter = require('./routes/live'); // Plan 872
const { publishPublicWrites } = require('./services/live-bus');
const { redactUrl } = require('./utils/redact-url')
const publicRouter = require('./routes/public');
const { logger } = require('./logger');

const app = express();
app.set('trust proxy', 1); // Required for Render/reverse-proxy: enables correct IP from X-Forwarded-For
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || 'http://localhost:4200,http://localhost:4201,http://localhost:4300').split(',').map(s => s.trim())

const STATIC_DIR = path.join(__dirname, '..', 'dist', 'food-vibe1.0', 'browser')

// ---------------------------------------------------------------------------
// Security middleware — runs first so ALL responses (static assets + API) get
// the correct security headers.
// ---------------------------------------------------------------------------
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:     ["'self'"],
      scriptSrc:      ["'self'"],
      // Angular injects <style> tags for component encapsulation at runtime.
      styleSrc:       ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc:        ["'self'", "https://fonts.gstatic.com"],
      // blob: needed for Excel/image export (FileReader → Blob → URL.createObjectURL)
      // res.cloudinary.com serves uploaded recipe/venue/profile images (CloudinaryService)
      imgSrc:         ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
      // api.cloudinary.com: direct browser upload (CloudinaryService.upload) — without this,
      // the browser blocks the request itself before it ever leaves (connect-src violation),
      // independent of whatever CORS headers Cloudinary's response carries.
      connectSrc:     ["'self'", "https://api.cloudinary.com"],
      // A recording is replayed from a blob: before it is sent, and a stored recording is played from the
      // file store's link (plans 623, 628).
      mediaSrc:       ["'self'", "blob:", "https://api.cloudinary.com", "https://res.cloudinary.com"],
      objectSrc:      ["'none'"],
      frameSrc:       ["'none'"],
      upgradeInsecureRequests: [],
      // Angular's CSS optimization: <link media="print" onload="this.media='all'">
      // Helmet defaults scriptSrcAttr to 'none' which blocks this inline handler.
      // 'unsafe-hashes' + the SHA-256 of the exact handler text allows only this one value.
      scriptSrcAttr:  ["'unsafe-hashes'", "'sha256-MhtPZXr7+LpJUY5qtMutB+qWfQtMaPccfe7QXtCcEYc='"],
    }
  }
}));

// ---------------------------------------------------------------------------
// gzip/deflate compression — large JSON list responses (products,
// recipes, dishes can run 100s of KB–1MB+ for accounts with big
// catalogs) shrink ~70-90% over the wire for near-zero CPU cost. Runs after
// Helmet (headers still apply to compressed responses) and before every
// route that produces a body.
// ---------------------------------------------------------------------------
// Plan 872: the live stream is never compressed (a buffered stream would hold its messages back).
app.use(compression({ filter: (req, res) => (req.path.startsWith('/api/v1/live') ? false : compression.filter(req, res)) }));

// ---------------------------------------------------------------------------
// Request logging (pino-http, Plan 383) — MUST come before express.static:
// express.static terminates the response for any file it matches, so requests for
// static assets never reach the logger if it's registered after. Asset paths are then
// left out of the request-complete line (autoLogging.ignore) so request logs stay about
// /api/. `responseTime` stops at headers-written, not body-transfer-complete — a fast
// number here does not prove a large JSON response was fast for the user; see the
// `data.query.perf` debug event in generic.js for the real pre-compression byte count.
//
// Every request gets an id: a well-formed incoming X-Request-Id is reused, anything else
// is replaced by a UUID. It is echoed as X-Request-Id on every response (readable by
// cross-origin slot frontends via corsOptions.exposedHeaders) and bound as `requestId`
// on req.log, so a client `http.error` and the server failure behind it share one id.
// ---------------------------------------------------------------------------
const REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/
const SLOW_REQUEST_MS = 2000

app.use(pinoHttp({
  logger,
  quietReqLogger: true,
  customAttributeKeys: { reqId: 'requestId' },
  genReqId(req, res) {
    const incoming = req.headers['x-request-id']
    const id = typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID()
    res.setHeader('X-Request-Id', id)
    return id
  },
  autoLogging: {
    ignore: req => {
      const path = req.url.split('?')[0]
      return path.startsWith('/assets/') || path.startsWith('/favicon') || HASHED_ASSET.test(path)
    },
  },
  // method/url/status only — no headers, no IP (PII rule, auth-and-logging skill).
  serializers: {
    // Plan 829: the quote link's token (/q/<token>) is a bearer secret too.
    req: req => ({ method: req.method, url: redactUrl(req.url).replace(/^(\/q\/)[^/?#]+/, '$1:token') }),
    res: res => ({ statusCode: res.statusCode }),
  },
  customProps: req => (req.user?.userId ? { userId: req.user.userId } : {}),
  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return 'error'
    if (Date.now() - res[pinoHttp.startTime] > SLOW_REQUEST_MS) return 'warn'
    return 'info'
  },
  customSuccessObject: (_req, _res, val) => ({
    ...val,
    event: val.responseTime > SLOW_REQUEST_MS ? 'http.request.slow' : 'http.request.ok',
  }),
  customErrorObject: (_req, _res, _err, val) => ({ ...val, event: 'http.request.failed' }),
}));

// ---------------------------------------------------------------------------
// Static files — served AFTER Helmet so assets also carry security headers,
// and AFTER the request logger so asset requests reach it (see the block above).
// MUST still come before /api/ catch-all.
//
// `ng build` content-hashes the JS/CSS bundles it generates ("outputHashing": "all"
// in angular.json), so those filenames can never change content — safe to cache for a
// year and skip revalidation entirely. Before this, express.static defaulted to
// maxAge: 0 and every page load spent ~30 conditional GETs round-tripping to a
// possibly-cold origin just to be told "304 Not Modified".
//
// Only the content-hashed bundles are safe to pin: their name changes whenever their
// content does. Everything else copied out of `public/` keeps its name across deploys —
// `assets/data/dictionary.json` above all, which every Hebrew UI string flows through —
// so pinning those would leave returning browsers stuck on a stale copy for a year with
// `immutable` telling them not to even ask. Those keep `no-cache`: they still revalidate
// and still return a 0-byte 304 when unchanged, exactly as before this change.
//
// index.html is in that same unhashed group. `index: false` additionally keeps
// express.static from serving it for "/" — that falls through to the SPA fallback below,
// which sets the same no-cache header in one place.
// ---------------------------------------------------------------------------
const HASHED_ASSET = /-[A-Z0-9]{8,}\.[a-z0-9]+$/

app.use(express.static(STATIC_DIR, {
  index: false,
  setHeaders: (res, filePath) => {
    res.setHeader(
      'Cache-Control',
      HASHED_ASSET.test(filePath) ? 'public, max-age=31536000, immutable' : 'no-cache'
    )
  }
}))

// An origin outside the allow-list is a client problem: plain 403, never the global error
// handler (no stack trace, no 500). Warned once per origin per process.
const rejectedOrigins = new Set();
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || ALLOWED_ORIGINS.includes(origin)) return next();
  if (!rejectedOrigins.has(origin)) {
    rejectedOrigins.add(origin);
    req.log.warn({ event: 'cors.origin_rejected', origin }, 'CORS origin not allowed');
  }
  return res.status(403).json({ error: 'Origin not allowed' });
});

const corsOptions = {
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true)
    } else {
      callback(new Error('CORS origin not allowed'))
    }
  },
  credentials: true,
  optionsSuccessStatus: 204,
  maxAge: 86400,
  exposedHeaders: ['X-Request-Id'],
}

// Respond 204 to OPTIONS preflights on every route before they reach handlers.
app.options('*', cors(corsOptions));

app.use(cors(corsOptions));

// Client log ingest (Plan 382) parses its own body with a 16 kb cap, so it mounts before
// the global 2 mb parser below.
app.use('/api/v1/log', logRouter);

// Plan 862: the waste body is parsed here first, so a repeated key can be refused.
app.use('/api/v1/waste', wasteRouter.bodyParser);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// ---------------------------------------------------------------------------
// Routes
// Auth routes bypass JWT middleware (they issue tokens, not consume them).
// Data routes require JWT for all write operations (POST / PUT / DELETE).
// ---------------------------------------------------------------------------
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/data', genericRouter);
// Plan 829: the owner's quote routes, matched before the events router.
app.use('/api/v1/events/:id/quotes', eventQuotesRouter);
app.use('/api/v1/events', eventsRouter);
app.use('/api/v1/clients', clientsRouter);
app.use('/api/v1/knowledge', knowledgeRouter);
app.use('/api/v1/requests', requestsRouter);
app.use('/api/v1/bookings', bookingsRouter);
app.use('/api/v1/ai', aiRouter)
// Plan 615: more specific than /api/v1/admin, so it is matched first.
app.use('/api/v1/admin/learning', adminLearningRouter);
app.use('/api/v1/admin/kitchens', adminKitchensRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/business', businessRouter);
app.use('/api/v1/stats', statsRouter);
app.use('/api/v1/product-import', productImportRouter);
app.use('/api/v1/customer-import', customerImportRouter);
app.use('/api/v1/price-history', priceHistoryRouter);
// Plan 615 (C-REGISTRY): empty routers, filled by plans 619, 631, 635, 633.
app.use('/api/v1/files', filesRouter);
app.use('/api/v1/access', accessRouter);
app.use('/api/v1/notifications', notificationsRouter);
app.use('/api/v1/geocode', geocodeRouter);
app.use('/api/v1/stock', stockRouter);
// Plan 862: waste logging.
app.use('/api/v1/waste', wasteRouter);
// Plan 846: goods receiving against a purchase order.
app.use('/api/v1/receiving', receivingRouter);
// Plan 855: mails a saved supplier order to the supplier's address.
app.use('/api/v1/purchase-orders', purchaseOrdersRouter);
// Plan 767: the menu design program's own router (the PDF measurement; plan 768 adds the export).
app.use('/api/v1/menu-design', menuDesignRouter);
app.use('/api/v1/diag', diagRouter);
// Plan 662 (C-REGISTRY-R): empty routers of the Restaurant program, filled by plans 664 and 667, 673, 675, 675.
app.use('/api/v1/floor-plan', floorPlanRouter);
app.use('/api/v1/waitlist', waitlistRouter);
app.use('/api/v1/conversations', conversationsRouter);
// Plan 752 (C-RUNS): what the assistant did, read only.
app.use('/api/v1/assistant-runs', assistantRunsRouter);
app.use('/api/v1/sim', simRouter);
// Plan 727: the monthly plan (money; owner and consultant only, module monthly_plan).
app.use('/api/v1/month-plans', monthPlansRouter);
// Plan 864: daily dish sales and the POS file import (money; owner and consultant only, module dish_analysis).
app.use('/api/v1/sales-days', salesDaysRouter);
// Plan 848: live prep sheets (module events; any member reads, saves and ticks).
app.use('/api/v1/prep-sheets', prepSheetsRouter);
// Plan 859: the daily prep sheet by station (module dish_analysis; any member reads, types on-hand and ticks).
app.use('/api/v1/daily-prep', dailyPrepRouter);
// Plan 543 (ADR 0030): the public door for non-members — never behind verifyToken, so no usage is recorded.
app.use('/api/v1/public', publishPublicWrites, publicRouter);
// Plan 872: the live channel (a ticket behind the token, then a Server-Sent-Events stream).
app.use('/api/v1/live', liveRouter);

// Plan 829: the client's quote page and PDF (public, guarded by the token only), before the SPA fallback.
app.use('/q', quotePageRouter);

app.use('/api/v1/monitor', monitorRouter);
// Plan 840: the support and feedback channel (report a problem, the platform admin's inbox).
app.use('/api/v1/support', supportRouter);
app.get('/api/v1/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

// ---------------------------------------------------------------------------
// Angular SPA fallback — catch-all after all /api/ routes
// API 404s must return JSON, not index.html.
//
// This path serves index.html itself and therefore bypasses the setHeaders
// callback on express.static above entirely. It must set Cache-Control on its
// own, or every deep-linked route ("/", "/recipe-book", …) would be cached for
// a year and returning browsers would never pick up a new deploy.
// ---------------------------------------------------------------------------
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' })
  }
  res.set('Cache-Control', 'no-cache')
  res.sendFile(path.join(STATIC_DIR, 'index.html'))
})

// ---------------------------------------------------------------------------
// Global error handler — never expose stack traces in production
// ---------------------------------------------------------------------------
app.use((err, req, res, _next) => {
  // The pino bridge (server/logger.js) persists this to app_logs with the request id.
  req.log.error({ err, event: 'server.unhandled', path: req.path }, err.message);
  if (process.env.NODE_ENV === 'production') {
    return res.status(500).json({ error: 'Internal server error' });
  }
  return res.status(500).json({ error: err.message, stack: err.stack });
});

module.exports = app;

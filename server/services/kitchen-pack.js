'use strict'
/**
 * ADR 0041: a kitchen file ("pack") becomes one ready business, prepared by a platform admin and owned by nobody yet.
 * All or nothing: every document is built and checked first, the `businesses` document is written last (without it
 * nothing of the kitchen can be opened), and any failure removes whatever was written under the new business id.
 */

const crypto = require('crypto')
const mongoose = require('mongoose')
const { newId } = require('../utils/id')
const { fixedText, textOrKey } = require('../utils/fixed-text')
const { normalizeProductName } = require('../utils/price-list-import')
const { MASTER_BUSINESS_ID } = require('../utils/business-scope')
const { LIVE } = require('../jobs/purge-deleted')
const { parseV2 } = require('../utils/schema-check')
const { businessSchema, BUSINESS_SETTINGS_DEFAULTS, SCHEMA_BY_COLLECTION } = require('../generated/schemas/entities')
const { NAME_MAX_LENGTH } = require('../generated/schemas/base.schema')
const { modulesForKind, MODULE_KEYS } = require('../generated/schemas/modules-pure')
const { normalizeUnit, unitFamily } = require('../generated/schemas/units/to-base')
const { cloneMasterDataToBusiness } = require('./clone-master')
const { getMasterVersion } = require('./master-version')
const { purgeBusinessDocs } = require('./business')

const col = name => mongoose.connection.db.collection(name)

/** The unit the recipe page itself saves a dish in. */
const PORTION_UNIT = 'מנה'
const DISH_NOTE_MAX = 200
/** How the file's units are stored: the price stays the number in the file, the line is weighed in the small unit. */
const UNITS = {
  g: { base: 'kg', line: 'gram', family: 'mass' },
  ml: { base: 'liter', line: 'ml', family: 'volume' },
  unit: { base: 'unit', line: 'unit', family: 'count' },
}
const FALLBACK_CATEGORY = 'other'
const PRODUCT_FIELDS = new Set(Object.keys(SCHEMA_BY_COLLECTION.products.shape))
const categoryNames = require('../../public/assets/data/dictionary.json').categories

/** A thrown rule: the route turns `code`, `status` and `kitchen` into the answer. */
function ruleError(code, status, extra = {}) {
  return Object.assign(new Error(code), { code, status, ...extra })
}

const stable = value => {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/** SHA-256 of what the file says; the time it was made does not count, so the same kitchen exported twice is the same file. */
function packHash(pack) {
  const { madeAt: _madeAt, ...content } = pack
  return crypto.createHash('sha256').update(stable(content)).digest('hex')
}

/** `name`, or "name (2)", "name (3)" … when it is taken; the answer is taken from now on. */
function freeName(name, taken) {
  for (let n = 1; ; n += 1) {
    const suffix = n === 1 ? '' : ` (${n})`
    const candidate = name.slice(0, NAME_MAX_LENGTH - suffix.length).trimEnd() + suffix
    const key = normalizeProductName(candidate)
    if (taken.has(key)) continue
    taken.add(key)
    return candidate
  }
}

/** The purchase units a catalogue product keeps when the file sets its price: never one that carries an old price or renames a measure. */
function keptPurchaseOptions(clone) {
  return (clone.purchaseOptions ?? [])
    .filter(option => unitFamily(option.unitSymbol) === 'custom')
    .map(({ priceOverride: _price, supplierIds: _suppliers, ...option }) => ({ ...option, uom: option.uom || clone.baseUnit }))
}

/** The shared catalogue's copy of a product, taking the file's price, yield and unit. It counts as edited, so a sync never overwrites it. */
function adoptedProduct(clone, item, source, now) {
  // An old catalogue product can carry a field the schema no longer knows; it does not come along.
  const known = Object.fromEntries(Object.entries(clone).filter(([field]) => PRODUCT_FIELDS.has(field)))
  const { allergenSource: _source, par: _par, pendingUnits: _pending, vatZeroRated, ...rest } = known
  return {
    ...rest,
    ...(typeof vatZeroRated === 'boolean' && { vatZeroRated }),
    baseUnit: UNITS[item.base].base,
    sources: [source],
    purchaseOptions: keptPurchaseOptions(clone),
    yieldFactor: item.yield,
    allergens: [],
    allergensUnchecked: true,
    minStockLevel: normalizeUnit(clone.baseUnit) === UNITS[item.base].base ? clone.minStockLevel : 0,
    updatedAt: now,
    _userModified: true,
  }
}

/**
 * Every document of the kitchen, built in memory. `catalogue` is what the new business got from the shared master
 * copy: `products` (whole documents), `recipeNames` (recipes and dishes) and `terms` (the shared taxonomy terms).
 */
function buildKitchenDocs(pack, { businessId, createdBy, contentHash, masterVersion, catalogue, now }) {
  const stamp = () => ({ _id: newId(), schemaVersion: 2, userId: createdBy, businessId, createdBy, createdAt: now, updatedAt: now })

  const supplier = {
    ...stamp(), nameHebrew: fixedText('kitchen_pack_supplier'), deliveryDays: [], minOrderMov: 0, leadTimeDays: 0,
  }

  const newTerms = []
  /** The key of the shared term with this key or this Hebrew name, else of a new term of this business. */
  const termKey = (kind, wanted) => {
    const known = [...catalogue.terms, ...newTerms].filter(t => t.kind === kind)
    const found = known.find(t => t.key === wanted) ?? known.find(t => textOrKey(t.key) === wanted)
    if (found) return found.key
    const sortOrder = known.reduce((max, t) => Math.max(max, t.sortOrder + 1), 0)
    // The legacy index allows one term per (kind, key, userId): the business id keeps two prepared kitchens apart.
    newTerms.push({ ...stamp(), userId: businessId, kind, key: wanted, sortOrder })
    return wanted
  }

  const cloneByName = new Map(catalogue.products.map(p => [normalizeProductName(p.nameHebrew), p]))
  const productNames = new Set(cloneByName.keys())
  const adopted = []
  const products = []
  const productByKey = new Map()
  for (const item of pack.products) {
    const source = { supplierId: supplier._id, price: item.price, addedBy: createdBy, addedAt: now }
    const nameKey = normalizeProductName(item.name)
    const clone = cloneByName.get(nameKey)
    const taken = clone && unitFamily(clone.baseUnit) === UNITS[item.base].family ? adoptedProduct(clone, item, source, now) : null
    let product
    // One broken product of the shared catalogue must not stop the whole kitchen: the file's product is then its own.
    if (taken && parseV2('products', taken).success) {
      cloneByName.delete(nameKey) // a second product of the file with the same name gets its own document
      product = taken
      adopted.push(product)
    } else {
      const group = item.group.trim()
      product = {
        ...stamp(),
        nameHebrew: freeName(item.name, productNames),
        baseUnit: UNITS[item.base].base,
        sources: [source],
        purchaseOptions: [],
        categories: [termKey('ingredientCategory', Object.hasOwn(categoryNames, group) ? group : FALLBACK_CATEGORY)],
        yieldFactor: item.yield,
        allergens: [],
        allergensUnchecked: true,
        minStockLevel: 0,
        expiryDaysDefault: 0,
      }
      products.push(product)
    }
    productByKey.set(item.key, product)
  }

  const recipeNames = new Set(catalogue.recipeNames.map(normalizeProductName))
  const menuNames = new Set()
  const estimateNote = fixedText('kitchen_pack_dish_note')
  const lineNote = { fixed: fixedText('kitchen_pack_line_fixed'), guess: fixedText('kitchen_pack_line_guess') }
  const dishes = []
  const menuDishes = []
  for (const item of pack.dishes) {
    const course = item.course ? { course: termKey('course', item.course) } : {}
    const dish = {
      ...stamp(),
      nameHebrew: freeName(item.name, recipeNames),
      ingredients: item.lines.map(line => {
        const product = productByKey.get(line.key)
        return {
          _id: newId(),
          referenceId: product._id,
          type: 'product',
          amount: line.amount,
          unit: UNITS[line.unit].line,
          note: line.fixed ? lineNote.fixed : lineNote.guess,
          nameSnapshot: product.nameHebrew,
        }
      }),
      steps: [],
      yieldAmount: 1,
      yieldUnit: PORTION_UNIT,
      defaultStation: '',
      isApproved: false,
      ...course,
    }
    dishes.push(dish)
    const fileNote = item.note.trim().replace(/\s+/g, ' ')
    menuDishes.push({
      ...stamp(),
      name: freeName(item.name, menuNames),
      ...course,
      ...(item.priceWithVat !== undefined && { priceWithVat: item.priceWithVat }),
      costSource: 'components',
      components: [{ kind: 'recipe', id: dish._id, amount: 1, unit: PORTION_UNIT }],
      active: true,
      note: (fileNote ? `${estimateNote} ${fileNote}` : estimateNote).slice(0, DISH_NOTE_MAX).trim(),
    })
  }

  const modules = modulesForKind(pack.kitchen.kind)
  const { profitTargetPct, safetyMarginPct, overrunThresholdPct } = BUSINESS_SETTINGS_DEFAULTS
  const business = {
    _id: businessId,
    name: pack.kitchen.name,
    // Until a real owner takes the kitchen it is the platform admin's; nobody signs in as its owner (ADR 0041).
    ownerId: createdBy,
    createdAt: now,
    internal: false,
    lastSyncedMasterVersion: masterVersion,
    settings: { profitTargetPct, safetyMarginPct, overrunThresholdPct, vatRatePct: pack.vatPct },
    modules: MODULE_KEYS.filter(key => key === 'dish_analysis' || modules.includes(key)),
    businessKind: pack.kitchen.kind,
    prepared: { at: now, by: createdBy, contentHash },
  }
  return { business, adopted, inserts: { suppliers: [supplier], taxonomyTerms: newTerms, products, dishes, menuDishes } }
}

/** INV-4: every document passes its own schema before the first one is written. */
function assertValid({ business, adopted, inserts }) {
  businessSchema.parse(business)
  for (const [type, docs] of [['products', adopted], ...Object.entries(inserts)]) {
    for (const doc of docs) {
      const { success, issues } = parseV2(type, doc)
      if (!success) throw Object.assign(new Error('KITCHEN_DOC_INVALID'), { type, issues })
    }
  }
}

async function readCatalogue(businessId) {
  const names = type => col(type).find({ businessId }, { projection: { nameHebrew: 1 } }).toArray()
  const [products, recipes, dishes, terms] = await Promise.all([
    col('products').find({ businessId }).toArray(),
    names('recipes'),
    names('dishes'),
    col('taxonomyTerms').find({ businessId: MASTER_BUSINESS_ID, kind: { $in: ['course', 'ingredientCategory'] }, ...LIVE }).toArray(),
  ])
  return { products, recipeNames: [...recipes, ...dishes].map(d => d.nameHebrew ?? ''), terms }
}

/** Refuses a file that is already in, and a second open kitchen with the same name. */
async function assertNotLoaded(contentHash, name) {
  const same = await col('businesses').findOne({ 'prepared.contentHash': contentHash }, { projection: { name: 1 } })
  if (same) throw ruleError('KITCHEN_FILE_LOADED', 409, { kitchen: same.name })
  const open = await col('businesses')
    .find({ prepared: { $exists: true }, 'prepared.handedOverAt': { $exists: false } }, { projection: { name: 1 } }).toArray()
  const twin = open.find(b => normalizeProductName(b.name) === normalizeProductName(name))
  if (twin) throw ruleError('KITCHEN_NAME_LOADED', 409, { kitchen: twin.name })
}

/** Makes the business of a checked file (`kitchenPackSchema`). Returns { business, counts }. */
async function createKitchenFromPack(pack, { createdBy, now = Date.now() }) {
  const contentHash = packHash(pack)
  await assertNotLoaded(contentHash, pack.kitchen.name)
  const businessId = newId()
  try {
    const masterVersion = await getMasterVersion()
    await cloneMasterDataToBusiness(businessId, { createdBy })
    const catalogue = await readCatalogue(businessId)
    const docs = buildKitchenDocs(pack, { businessId, createdBy, contentHash, masterVersion, catalogue, now })
    assertValid(docs)
    if (docs.adopted.length) {
      await col('products').bulkWrite(docs.adopted.map(doc => ({ replaceOne: { filter: { _id: doc._id, businessId }, replacement: doc } })))
    }
    for (const [type, rows] of Object.entries(docs.inserts)) {
      if (rows.length) await col(type).insertMany(rows)
    }
    await col('businesses').insertOne(docs.business)
    return {
      business: docs.business,
      counts: { products: pack.products.length, dishes: pack.dishes.length, fromCatalogue: docs.adopted.length },
    }
  } catch (err) {
    await purgeBusinessDocs(mongoose.connection.db, businessId)
    // Two loads of one file at the same moment: the unique index lets only the first one in.
    if (err.code === 11000 && err.keyPattern?.['prepared.contentHash']) {
      throw ruleError('KITCHEN_FILE_LOADED', 409, { kitchen: pack.kitchen.name })
    }
    throw err
  }
}

module.exports = { createKitchenFromPack, buildKitchenDocs, packHash }

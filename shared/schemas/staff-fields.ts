/**
 * Which top-level fields of an entity a staff member may read. The server trims every other
 * field (base fields stay) from staff reads of a type listed here; types not listed are untouched.
 */
export const STAFF_READ_FIELDS: Record<string, readonly string[]> = {
  clients: ['name', 'phone', 'tags', 'kinds'],
  // Plan 615 (C-REGISTRY): staff see an invoice's header only, and never a diagnosis's selling prices.
  invoices: ['supplierName', 'invoiceDate', 'invoiceNumber'],
  diagnoses: ['name', 'status'],
  // Plan 919 (Q-006): staff read a dish's name, course, active flag and note; never a price or cost (plan 724 trimmed the rest).
  menuDishes: ['name', 'course', 'active', 'note'],
  dishSalesMonths: [],
  dishSalesAliases: [],
  // Plan 832: a template carries prices; staff read base fields only.
  eventTemplates: []
}

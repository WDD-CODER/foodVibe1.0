'use strict';
/** Closed list of AI feature keys for the usage ledger (plan 566, C-AIUSAGE). */
const AI_FEATURES = Object.freeze([
  'recipe_generate',
  'parse_text',
  'generate_from_url',
  'parse_price_list',
  'product_match',
  'product_from_image',
  'receipt_photo',
  'knowledge_import',
  'frontdesk_turn',
  'frontdesk_suggest',
  'voice_transcribe',
  'knowledge_correction',
  'eval',
  // Plan 566 extension: routes the contract list missed (R-21: every call metered).
  'recipe_patch',
  'menu_generate',
  'menu_patch',
  'product_generate',
  'product_patch',
  'recipe_from_image',
  // Modules program (plan 615, C-REGISTRY).
  'logistics_extract',
  'invoice_read',
  'menu_prices_parse',
  'stock_extract',
  // Menu design program (plan 764, C-AI).
  'menu_design_variants',
  'menu_design_refine',
  'menu_from_text',
  // Plan 773: a design from a picture of the chef's own menu (the picture without its text, then its colours and fonts).
  'menu_design_background',
  // Plan 841: the dishes read from a menu photo or pasted menu text.
  'menu_import_dishes',
  // Plan 1006: every model call of the operator assistant's turn.
  'operator_turn',
]);

function isAiFeature(key) {
  return typeof key === 'string' && AI_FEATURES.includes(key);
}

module.exports = { AI_FEATURES, isAiFeature };

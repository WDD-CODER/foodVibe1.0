'use strict';
/** Plan 679 (C-AIKEY): the model key of a business. Plan 1019: the settings are read in `ai/provider-config.js`. */
const { keyFor, hasAiKey } = require('./ai/provider-config');

module.exports = { keyFor, hasAiKey };

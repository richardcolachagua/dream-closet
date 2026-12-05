const functions = require('firebase-functions/v1');
const {db} = require('../config/firebase');
const {createSearchQuotaService} = require('./quota/searchQuotaService');
const {
  createSearchExecutionService,
} = require('./services/searchExecutionService');
const {
  createPersonalizationSignalsLoader,
} = require('./services/personalizationSignals');
const {performSearch} = require('./services/performSearch');
const {createSearchHandlers} = require('./searchHandlers');

const {createEntitlementRefresh} = require('./quota/entitlementRefresh');
const {searchAppCheckEnforced} = require('./utils/searchReleaseConfig');
const quotaService = createSearchQuotaService({
  db, refreshEntitlement: createEntitlementRefresh({db}).refresh,
});

const executionService = createSearchExecutionService({
  db,
  quotaService,
  loadPersonalizationSignals: createPersonalizationSignalsLoader({db}),
  performSearch: (payload, personalization) => performSearch({
    ...payload,
    brightDataDb: db,
    personalization,
  }),
});

const handlers = createSearchHandlers({
  quotaService,
  executionService,
});

const searchProducts = functions
    .runWith({
      timeoutSeconds: 120,
      memory: '512MB',
      enforceAppCheck: searchAppCheckEnforced(),
      secrets: ['BRIGHTDATA_API_KEY'],
    })
    .https.onCall(handlers.searchProducts);

module.exports = {
  searchProducts,
};

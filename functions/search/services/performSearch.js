const {searchAsos} = require('../providers/asosProvider');
const {
  searchRealTimeProducts,
} = require('../providers/realTimeProductProvider');
const {
  normalizeCombinedResults,
} = require('../normalization/normalizeProducts');
const {applyProductFilters} = require('../filtering/applyProductFilters');
const {dedupeProducts} = require('../filtering/dedupeProducts');
const {sortProducts} = require('../filtering/sortProducts');
const {
  rankProducts,
  hasPersonalizationSignals,
} = require('../filtering/rankProducts');
const {
  isBrightDataEnabled,
  searchBrightDataProducts,
} = require('../providers/brightDataProvider');
const {SEARCH_BUDGET_MS, runProvider} = require('./providerExecution');

const PROVIDERS = [
  {
    name: 'asos',
    label: 'ASOS',
    search: searchAsos,
    normalize: (items) => normalizeCombinedResults(items, []),
  },
  {
    name: 'realtime',
    label: 'Marketplace',
    search: searchRealTimeProducts,
    normalize: (items) => normalizeCombinedResults([], items),
  },
];

const performSearch = async ({
  query,
  gender = '',
  filters = {},
  sort = 'relevance',
  page = 1,
  pageSize = 24,
  brightDataDb,
  personalization = null,
}) => {
  const providers = [...PROVIDERS];
  if (brightDataDb && isBrightDataEnabled()) {
    providers.push({
      name: 'brightdata',
      label: 'Google Shopping',
      search: (request) => searchBrightDataProducts({
        ...request,
        db: brightDataDb,
      }),
      normalize: (items) => items,
    });
  }
  const request = {query, gender, page, pageSize, sort};
  const deadlineAt = Date.now() + SEARCH_BUDGET_MS;
  const calls = await Promise.all(providers.map((provider) =>
    runProvider({...provider, request, deadlineAt}),
  ));
  const warnings = [];
  calls.forEach((call, index) => {
    if (call.status === 'rejected') {
      // Never log the Axios error, headers, request config, or user query.
      console.error('search_provider_health', call.health);
      warnings.push(
          `${providers[index].label} search is temporarily unavailable.`,
      );
    } else if (typeof console.info === 'function') {
      console.info('search_provider_health', call.health);
    }
    if (call.pending) {
      warnings.push(
          call.value.length ?
            'New Google Shopping results are still being prepared.' :
            'Google Shopping results are still being prepared; try this search again shortly.',
      );
    }
  });
  if (calls.every((call) => call.status === 'rejected')) {
    const error = new Error(
        'All search providers are temporarily unavailable.',
    );
    error.code = 'SEARCH_ALL_PROVIDERS_FAILED';
    throw error;
  }
  const normalized = calls.flatMap((call) => call.value);
  const filtered = applyProductFilters(dedupeProducts(normalized), filters);
  const sorted = sortProducts(filtered, sort);
  const usePersonalization =
    sort === 'relevance' && hasPersonalizationSignals(personalization);
  const results = sort === 'relevance' ?
    rankProducts(sorted, query, usePersonalization ? personalization : null) :
    sorted;
  const sources = Object.fromEntries(providers.map((provider, index) => [
    provider.name,
    calls[index].status === 'fulfilled' ? calls[index].receivedCount : 0,
  ]));
  const retailerSourceLabels = new Set(
      results
          .filter((product) => product?.linkType !== 'marketplace')
          .map((product) => String(product?.source || '').trim().toLowerCase())
          .filter((source) => source && source !== 'unknown'),
  );
  const coverage = {
    uniqueProducts: results.length,
    retailerSourceCount: retailerSourceLabels.size,
    providersSucceeded: calls.filter((call) => call.status === 'fulfilled').length,
  };
  if (typeof console.info === 'function') {
    console.info('search_coverage', coverage);
  }

  return {
    results,
    total: results.length,
    totalScope: 'provider-window',
    paginationMode: 'provider-window-v1',
    page: Number(page),
    pageSize: Number(pageSize),
    hasMore:
      Number(page) < 1000 &&
      calls.some(
          (call) =>
            call.status === 'fulfilled' && call.receivedCount >= Number(pageSize),
      ),
    warnings,
    ordering: {
      ...Object.fromEntries(providers.map((provider) => [
        provider.name,
        sort === 'relevance' ?
          provider.name === 'asos' ?
            'provider-default-unverified' :
            provider.name === 'realtime' ?
              'best-match-unverified' :
              'provider-default-unverified' :
          sort,
      ])),
      combined: sort === 'relevance' ?
        usePersonalization ? 'local-query-and-personalization-v2' : 'local-query-match-v1' :
        sort,
    },
    sources,
    coverage,
    ...(usePersonalization ? {
      personalization: {
        applied: true,
        sources: {
          styleProfile: Boolean(personalization.sources?.styleProfile),
          savedActivity: Boolean(personalization.sources?.savedActivity),
        },
      },
    } : {}),
  };
};
module.exports = {performSearch};

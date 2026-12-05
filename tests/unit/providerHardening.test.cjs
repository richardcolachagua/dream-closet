const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const runtime = require('../../functions/search/services/providerExecution');
const {runProvider, requireProductArray} = runtime;
const {buildSearchQuery} = require('../../functions/search/utils/buildSearchQuery');
const {
  rankProducts,
  hasPersonalizationSignals,
} = require('../../functions/search/filtering/rankProducts');
const {mapSortForAsos, mapSortForRealtime} =
  require('../../functions/search/utils/sortMappings');

const run = (search, extra = {}) => runProvider({
  name: 'test', search, normalize: (items) => items,
  request: {}, deadlineAt: Date.now() + 1000, ...extra,
});
const load = (file, dependencies, extra = {}) => {
  const module = {exports: {}};
  const filename = path.resolve(__dirname, '../../functions/search', file);
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    module, console: {error() {}, info() {}},
    require(id) {
      if (!(id in dependencies)) throw new Error(`Unexpected dependency: ${id}`);
      return dependencies[id];
    },
    ...extra,
  }, {filename});
  return module.exports;
};

test('valid empty arrays remain successful', async () => {
  const result = await run(async () => []);
  assert.equal(result.status, 'fulfilled');
  assert.equal(result.health.outcome, 'empty');
});
test('malformed lists are not empty successes', async () => {
  for (const value of [undefined, null, {}, 'products']) {
    assert.throws(() => requireProductArray(value));
    const result = await run(async () => value);
    assert.equal(result.health.outcome, 'malformed_response');
  }
});
test('synchronous adapter errors are contained', async () => {
  const result = await run(() => { throw new Error('private'); });
  assert.equal(result.status, 'rejected');
  assert.equal(result.health.outcome, 'upstream_error');
});
test('partially usable records survive with counts', async () => {
  const result = await run(async () => [null, {id: 'a'}], {
    normalize: (items) => items.filter(Boolean),
  });
  assert.equal(result.value.length, 1);
  assert.equal(result.health.receivedCount, 2);
  assert.equal(result.health.rejectedCount, 1);
});
test('nonempty responses with no usable records fail', async () => {
  const result = await run(async () => [null], {normalize: () => []});
  assert.equal(result.health.outcome, 'unusable_records');
});
test('normalizer failures are contained', async () => {
  const result = await run(async () => [1], {
    normalize: () => { throw new Error('private payload'); },
  });
  assert.equal(result.status, 'rejected');
  assert.ok(!JSON.stringify(result).includes('private payload'));
});
test('deadline bounds waiting and signals cancellation', async () => {
  let signal;
  const result = await run(({signal: value}) => {
    signal = value;
    return new Promise(() => {});
  }, {deadlineAt: Date.now() + 20});
  assert.equal(result.health.outcome, 'timeout');
  assert.equal(signal.aborted, true);
});
test('expired budget does not call provider', async () => {
  let called = false;
  const result = await run(() => { called = true; return []; },
      {deadlineAt: Date.now() - 1});
  assert.equal(called, false);
  assert.equal(result.health.outcome, 'timeout');
});
test('late rejections remain handled after timeout', async () => {
  let rejectProvider;
  const result = await run(() => new Promise((resolve, reject) => {
    rejectProvider = reject;
  }), {deadlineAt: Date.now() + 20});
  assert.equal(result.status, 'rejected');
  rejectProvider(new Error('late failure'));
  await new Promise((resolve) => setImmediate(resolve));
});
test('health contains only allowlisted values', async () => {
  const error = Object.assign(new Error('SECRET'), {
    response: {status: 429, data: {secret: 'SECRET'}},
    config: {headers: {key: 'SECRET'}},
  });
  const result = await run(async () => { throw error; });
  assert.equal(result.health.httpStatus, 429);
  assert.ok(!JSON.stringify(result).includes('SECRET'));
  assert.deepEqual(Object.keys(result.health).sort(), [
    'durationMs', 'httpStatus', 'normalizedCount', 'outcome', 'pending',
    'provider', 'receivedCount', 'rejectedCount',
  ]);
});
test('pending providers return an empty or stale result without failing the search', async () => {
  const result = await run(async () => ({
    products: [{id: 'cached'}],
    pending: true,
  }));
  assert.equal(result.status, 'fulfilled');
  assert.equal(result.pending, true);
  assert.equal(result.value[0].id, 'cached');
  assert.equal(result.health.outcome, 'success');
  assert.equal(result.health.pending, true);
});
test('runner clears timer after successful completion', async () => {
  let cleared = false;
  const custom = load('services/providerExecution.js', {}, {
    AbortController,
    setTimeout: () => 123,
    clearTimeout: (timer) => { cleared = timer === 123; },
  });
  await custom.runProvider({name: 'test', search: async () => [],
    normalize: (items) => items, request: {}, deadlineAt: Date.now() + 1000});
  assert.equal(cleared, true);
});
test('credentials are trimmed and missing values fail safely', () => {
  for (const value of [undefined, '', '  ', 'bad key', ' secret ']) {
    const {getRapidApiKey} = load('utils/rapidApi.js', {}, {
      process: {env: {RAPIDAPI_KEY: value}},
    });
    if (value === ' secret ') {
      assert.equal(getRapidApiKey(), 'secret');
    } else {
      assert.throws(getRapidApiKey, (error) =>
        error.code === 'PROVIDER_CONFIGURATION' && !error.message.includes('bad key'));
    }
  }
});
test('query hints do not duplicate or contradict explicit wording', () => {
  assert.equal(buildSearchQuery('women linen shirt', 'female'), 'women linen shirt');
  assert.equal(buildSearchQuery("Women's linen shirt", 'male'), "Women's linen shirt");
  assert.equal(buildSearchQuery('  linen   shirt ', 'female'), 'women linen shirt');
  assert.equal(buildSearchQuery('unisex hoodie', 'male'), 'unisex hoodie');
  assert.equal(buildSearchQuery('human print shirt', 'male'), 'men human print shirt');
});
test('ASOS relevance requests default ordering, not freshness', () => {
  assert.equal(mapSortForAsos('relevance'), undefined);
  assert.equal(mapSortForAsos('newest'), 'freshness');
  assert.equal(mapSortForRealtime('relevance'), 'BEST_MATCH');
});

for (const provider of ['asos', 'realtime']) {
  test(`${provider} adapter validates envelopes and passes signal/timeout`, async () => {
    let config;
    let response = provider === 'asos' ? {data: {products: []}} :
      {data: {data: {products: []}}};
    const deps = {
      axios: {request: async (value) => { config = value; return response; }},
      '../utils/rapidApi': {getRapidApiKey: () => 'test-key'},
      '../utils/buildSearchQuery': {buildSearchQuery: (query) => query},
      '../utils/sortMappings': {mapSortForAsos, mapSortForRealtime},
      '../services/providerExecution': runtime,
    };
    const module = load(provider === 'asos' ? 'providers/asosProvider.js' :
      'providers/realTimeProductProvider.js', deps);
    const search = module.searchAsos || module.searchRealTimeProducts;
    const signal = new AbortController().signal;
    assert.equal((await search({query: 'shirt', signal})).length, 0);
    assert.equal(config.signal, signal);
    assert.equal(config.timeout, 9000);
    assert.equal(config.headers['x-rapidapi-key'], 'test-key');
    if (provider === 'asos') assert.equal('sort' in config.params, false);
    response = {data: {}};
    await assert.rejects(search({query: 'shirt'}), (error) =>
      error.code === 'PROVIDER_RESPONSE_INVALID');
  });
}

test('aggregation preserves partial success and emits sanitized health', async () => {
  const messages = [];
  const deps = {
    '../providers/asosProvider': {searchAsos: async () => {
      throw new Error('SECRET');
    }},
    '../providers/realTimeProductProvider': {
      searchRealTimeProducts: async () => [{id: 'ok'}],
    },
    '../providers/brightDataProvider': {
      isBrightDataEnabled: () => false,
      searchBrightDataProducts: async () => ({products: [], pending: false}),
    },
    '../normalization/normalizeProducts': {
      normalizeCombinedResults: (a, b) => [...a, ...b],
    },
    '../filtering/applyProductFilters': {applyProductFilters: (items) => items},
    '../filtering/dedupeProducts': {dedupeProducts: (items) => items},
    '../filtering/sortProducts': {sortProducts: (items) => items},
    '../filtering/rankProducts': {rankProducts, hasPersonalizationSignals},
    './providerExecution': runtime,
  };
  const {performSearch} = load('services/performSearch.js', deps, {
    console: {error: (...args) => messages.push(args), info() {}},
  });
  const result = await performSearch({query: 'shirt'});
  assert.equal(result.results.length, 1);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.ordering.asos, 'provider-default-unverified');
  assert.equal(result.ordering.combined, 'local-query-match-v1');
  assert.equal(result.coverage.uniqueProducts, 1);
  assert.ok(!JSON.stringify(messages).includes('SECRET'));
});

test('combined relevance ranking promotes title matches across providers', async () => {
  const dependencies = {
    '../providers/asosProvider': {
      searchAsos: async () => [
        {id: 'weak', name: 'White wool sweater', source: 'ASOS'},
      ],
    },
    '../providers/realTimeProductProvider': {
      searchRealTimeProducts: async () => [
        {id: 'strong', name: 'Black denim jacket', source: 'Store A'},
      ],
    },
    '../providers/brightDataProvider': {
      isBrightDataEnabled: () => false,
      searchBrightDataProducts: async () => ({products: [], pending: false}),
    },
    '../normalization/normalizeProducts': {
      normalizeCombinedResults: (asos, realtime) => [...asos, ...realtime],
    },
    '../filtering/applyProductFilters': {applyProductFilters: (items) => items},
    '../filtering/dedupeProducts': {dedupeProducts: (items) => items},
    '../filtering/sortProducts': {sortProducts: (items) => items},
    '../filtering/rankProducts': {rankProducts, hasPersonalizationSignals},
    './providerExecution': runtime,
  };
  const {performSearch} = load(
      'services/performSearch.js',
      dependencies,
      {console: {error() {}, info() {}}},
  );

  const result = await performSearch({query: 'black denim jacket'});

  assert.equal(result.results[0].id, 'strong');
  assert.equal(result.results[1].id, 'weak');
  assert.equal(result.coverage.retailerSourceCount, 2);
});

test('personalized signals refine relevance order and expose their influence', async () => {
  const dependencies = {
    '../providers/asosProvider': {
      searchAsos: async () => [
        {
          id: 'other-brand',
          name: 'Black denim jacket',
          brand: 'Other',
          source: 'ASOS',
        },
      ],
    },
    '../providers/realTimeProductProvider': {
      searchRealTimeProducts: async () => [
        {
          id: 'preferred-brand',
          name: 'Black denim jacket',
          brand: 'Aritzia',
          source: 'Store A',
        },
      ],
    },
    '../providers/brightDataProvider': {
      isBrightDataEnabled: () => false,
      searchBrightDataProducts: async () => ({products: [], pending: false}),
    },
    '../normalization/normalizeProducts': {
      normalizeCombinedResults: (asos, realtime) => [...asos, ...realtime],
    },
    '../filtering/applyProductFilters': {applyProductFilters: (items) => items},
    '../filtering/dedupeProducts': {dedupeProducts: (items) => items},
    '../filtering/sortProducts': {sortProducts: (items) => items},
    '../filtering/rankProducts': {rankProducts, hasPersonalizationSignals},
    './providerExecution': runtime,
  };
  const {performSearch} = load(
      'services/performSearch.js',
      dependencies,
      {console: {error() {}, info() {}}},
  );

  const result = await performSearch({
    query: 'black denim jacket',
    personalization: {
      brands: ['Aritzia'],
      categories: ['outerwear'],
      keywords: ['denim'],
      sources: {styleProfile: true, savedActivity: true},
    },
  });

  assert.equal(result.results.length, 2);
  assert.equal(result.results[0].id, 'preferred-brand');
  assert.equal(result.results[1].id, 'other-brand');
  assert.equal(result.ordering.combined, 'local-query-and-personalization-v2');
  assert.equal(result.personalization.applied, true);
  assert.equal(result.personalization.sources.styleProfile, true);
  assert.equal(result.personalization.sources.savedActivity, true);
});

test('Google Shopping cache results are aggregated and pending work is surfaced', async () => {
  const dependencies = {
    '../providers/asosProvider': {searchAsos: async () => []},
    '../providers/realTimeProductProvider': {
      searchRealTimeProducts: async () => [],
    },
    '../providers/brightDataProvider': {
      isBrightDataEnabled: () => true,
      searchBrightDataProducts: async () => ({
        products: [{
          id: 'brightdata-1',
          source: 'Example Store',
          linkType: 'marketplace',
        }],
        pending: true,
      }),
    },
    '../normalization/normalizeProducts': {
      normalizeCombinedResults: (asos, realtime) => [...asos, ...realtime],
    },
    '../filtering/applyProductFilters': {applyProductFilters: (items) => items},
    '../filtering/dedupeProducts': {dedupeProducts: (items) => items},
    '../filtering/sortProducts': {sortProducts: (items) => items},
    '../filtering/rankProducts': {rankProducts, hasPersonalizationSignals},
    './providerExecution': runtime,
  };
  const {performSearch} = load(
      'services/performSearch.js',
      dependencies,
      {console: {error() {}, info() {}}},
  );
  const result = await performSearch({
    query: 'linen shirt',
    brightDataDb: {collection() {}},
  });

  assert.equal(result.results[0].id, 'brightdata-1');
  assert.equal(result.sources.brightdata, 1);
  assert.equal(result.coverage.retailerSourceCount, 0);
  assert.ok(result.warnings.some((warning) =>
    warning.includes('still being prepared')));
});

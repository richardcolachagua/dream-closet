const test = require('node:test');
const assert = require('node:assert/strict');
const {createSearchExecutionService} = require(
    '../../functions/search/services/searchExecutionService',
);

const now = 1_000;

const createDb = () => {
  const documents = new Map();
  const makeCollection = (path, parent) => {
    const reference = {path, parent};
    reference.doc = (id) => makeDocument(`${path}/${id}`, reference);
    return reference;
  };
  const makeDocument = (path, parent) => {
    const reference = {path, parent};
    reference.collection = (name) =>
      makeCollection(`${path}/${name}`, reference);
    return reference;
  };

  return {
    collection: (name) => makeCollection(name, null),
    runTransaction: async (operation) => operation({
      get: async (reference) => {
        if (reference.path.startsWith('accountDeletions/')) {
          return {exists: false};
        }
        if (/^searchUsage\/[^/]+\/reservations\/[^/]+$/.test(reference.path)) {
          return {
            exists: true,
            data: () => ({expiresAtMs: now + 60_000}),
          };
        }
        const data = documents.get(reference.path);
        return {
          exists: data !== undefined,
          data: () => data,
        };
      },
      set: (reference, data) => documents.set(reference.path, data),
      update: (reference, data) => documents.set(reference.path, {
        ...documents.get(reference.path),
        ...data,
      }),
    }),
  };
};

const createAuth = (provider = 'password') => ({
  uid: 'personalization-user',
  token: {firebase: {sign_in_provider: provider}},
});

const quotaService = {
  reserveSearch: async () => ({
    reservationExpiresAt: new Date(now + 60_000).toISOString(),
    quota: {tier: 'free', remaining: 4},
    reused: false,
  }),
};

const runSearch = (service, auth) => service.runSearch({
  auth,
  requestId: 'personalization-request-123',
  payload: {
    query: 'black dress',
    gender: '',
    filters: {},
    sort: 'relevance',
    page: 1,
    pageSize: 24,
  },
});

test('passes registered-user style signals to search ranking', async () => {
  const calls = [];
  const service = createSearchExecutionService({
    db: createDb(),
    quotaService,
    clock: () => now,
    loadPersonalizationSignals: async (uid) => {
      calls.push(['load', uid]);
      return {categories: ['dresses'], brands: [], keywords: []};
    },
    performSearch: async (...args) => {
      calls.push(['search', ...args]);
      return {results: [{id: 'dress'}], warnings: []};
    },
  });

  const response = await runSearch(service, createAuth());

  assert.equal(calls[0][0], 'load');
  assert.equal(calls[0][1], 'personalization-user');
  assert.equal(calls[1][0], 'search');
  assert.deepEqual(calls[1][2], {
    categories: ['dresses'],
    brands: [],
    keywords: [],
  });
  assert.equal(response.results[0].id, 'dress');
});

test('does not load profile signals for anonymous visitors', async () => {
  const calls = [];
  const service = createSearchExecutionService({
    db: createDb(),
    quotaService,
    clock: () => now,
    loadPersonalizationSignals: async () => {
      calls.push('load');
      return null;
    },
    performSearch: async (...args) => {
      calls.push(['search', ...args]);
      return {results: [], warnings: []};
    },
  });

  await runSearch(service, createAuth('anonymous'));

  assert.equal(calls.some((call) => call === 'load'), false);
  assert.equal(calls[0][0], 'search');
  assert.equal(calls[0].length, 2);
});

test('continues with relevance-only results and a warning when signals fail to load', async () => {
  const originalError = console.error;
  console.error = () => {};
  const service = createSearchExecutionService({
    db: createDb(),
    quotaService,
    clock: () => now,
    loadPersonalizationSignals: async () => {
      const error = new Error('private storage detail');
      error.code = 'permission-denied';
      throw error;
    },
    performSearch: async (payload) => ({
      results: [{id: payload.query}],
      warnings: [],
    }),
  });

  try {
    const response = await runSearch(service, createAuth());
    assert.equal(response.results[0].id, 'black dress');
    assert.ok(response.warnings.some((warning) =>
      warning.includes('temporarily unavailable')));
    assert.ok(!JSON.stringify(response).includes('private storage detail'));
  } finally {
    console.error = originalError;
  }
});

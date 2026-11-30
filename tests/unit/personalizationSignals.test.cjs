const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_SAVED_RECORDS,
  buildPersonalizationSignals,
  createPersonalizationSignalsLoader,
} = require('../../functions/search/services/personalizationSignals');

test('builds bounded style and saved-activity signals without empty profiles', () => {
  assert.equal(buildPersonalizationSignals({}), null);

  const signals = buildPersonalizationSignals({
    profile: {
      onboarding: {
        categories: ['dresses', 'tops'],
        brands: ['Aritzia'],
      },
    },
    savedItems: [
      {name: 'Black linen midi dress', brand: 'Reformation'},
      {name: 'Oversized wool coat', brand: 'Aritzia'},
    ],
    savedSearches: [{query: 'red leather boots for winter'}],
  });

  assert.deepEqual(signals.categories, ['dresses', 'tops']);
  assert.deepEqual(signals.brands, ['Aritzia', 'Reformation']);
  assert.deepEqual(signals.keywords, [
    'black',
    'linen',
    'midi',
    'dress',
    'oversized',
    'wool',
    'coat',
    'red',
    'leather',
    'boots',
    'winter',
  ]);
});

test('loads only a bounded recent window from the authenticated user paths', async () => {
  const calls = [];
  const docs = (records) => ({
    docs: records.map((record) => ({data: () => record})),
  });
  const query = (collectionName) => ({
    orderBy: (field, direction) => {
      calls.push([collectionName, field, direction]);
      return {
        limit: (size) => {
          calls.push([collectionName, 'limit', size]);
          return {
            get: async () => docs(collectionName === 'savedItems' ?
              [{name: 'Silk blouse', brand: 'COS'}] :
              [{query: 'minimal black trousers'}]),
          };
        },
      };
    },
  });
  const db = {
    collection: (name) => ({
      doc: (uid) => ({
        get: async () => {
          calls.push([name, uid]);
          return {
            exists: true,
            data: () => ({onboarding: {categories: ['tops'], brands: []}}),
          };
        },
        collection: query,
      }),
    }),
  };

  const loadSignals = createPersonalizationSignalsLoader({db});
  const signals = await loadSignals('user-123');

  assert.deepEqual(signals.categories, ['tops']);
  assert.deepEqual(signals.brands, ['COS']);
  assert.ok(calls.some((call) => call[1] === 'user-123'));
  assert.equal(
      calls.filter((call) => call[1] === 'limit').every(
          (call) => call[2] === MAX_SAVED_RECORDS,
      ),
      true,
  );
});

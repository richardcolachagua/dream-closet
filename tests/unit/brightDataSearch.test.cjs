const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CACHE_COLLECTION,
  CACHE_TTL_MS,
  BRIGHTDATA_DATASET_ID,
  buildShoppingUrl,
  createBrightDataSearchCache,
} = require('../../functions/search/services/brightDataSearchCache');
const {
  normalizeBrightDataProduct,
} = require('../../functions/search/normalization/normalizeBrightDataProduct');

const makeFirestore = () => {
  const documents = new Map();
  let transactionTail = Promise.resolve();
  const reference = (id) => ({id, collectionName: CACHE_COLLECTION});
  const transaction = {
    async get(ref) {
      const value = documents.get(ref.id);
      return {
        exists: Boolean(value),
        data: () => value && structuredClone(value),
      };
    },
    set(ref, value, options = {}) {
      documents.set(ref.id, options.merge ?
        {...documents.get(ref.id), ...structuredClone(value)} :
        structuredClone(value));
    },
    update(ref, value) {
      if (!documents.has(ref.id)) throw new Error('Missing document');
      documents.set(ref.id, {...documents.get(ref.id), ...structuredClone(value)});
    },
  };
  const db = {
    collection(name) {
      assert.equal(name, CACHE_COLLECTION);
      const filters = [];
      return {
        doc: reference,
        where(field, operator, value) {
          filters.push({field, operator, value});
          return this;
        },
        limit() {
          return this;
        },
        async get() {
          const docs = [...documents.entries()]
              .filter(([, data]) => filters.every(({field, operator, value}) =>
                operator === '==' ? data[field] === value :
                  operator === '<=' ? data[field] <= value :
                    false,
              ))
              .map(([id]) => ({id}));
          return {docs};
        },
      };
    },
    runTransaction(callback) {
      const result = transactionTail.then(() => callback(transaction));
      transactionTail = result.catch(() => {});
      return result;
    },
  };
  return {db, documents};
};

const documentedRecord = {
  url: 'https://www.google.com/search?ibp=oshop&q=linen+shirt&prds=productid:123',
  product_id: '123',
  title: 'Linen Button-Down Shirt',
  final_price: 29.99,
  initial_price: 39.99,
  currency: 'USD',
  image: 'https://images.example.test/linen-shirt.jpg',
};

test('normalizes the documented Google Shopping output schema', () => {
  const product = normalizeBrightDataProduct(documentedRecord);

  assert.equal(product.provider, 'brightdata');
  assert.equal(product.name, documentedRecord.title);
  assert.equal(product.numericPrice, 29.99);
  assert.equal(product.currency, 'USD');
  assert.equal(product.source, 'Google Shopping');
  assert.equal(product.linkType, 'marketplace');
  assert.equal(product.productUrl, documentedRecord.url);
  assert.equal(product.imageUrl, documentedRecord.image);
});

test('supports seller and price fields present in richer account responses', () => {
  const product = normalizeBrightDataProduct({
    url: documentedRecord.url,
    product_id: documentedRecord.product_id,
    title: documentedRecord.title,
    item_price: '9.99',
    currency: 'SGD',
    store_name: 'Pontal Brazil',
    seller_url: 'https://www.google.com/goto?url=https%3A%2F%2Fstore.example.test',
  });

  assert.equal(product.numericPrice, 9.99);
  assert.equal(product.currency, 'SGD');
  assert.equal(product.source, 'Pontal Brazil');
  assert.equal(product.linkType, 'marketplace');
  assert.match(product.productUrl, /google\.com\/goto/u);
});

test('starts one bounded async scrape per normalized query and caches results', async () => {
  const {db, documents} = makeFirestore();
  const requests = [];
  let now = 100000;
  const axiosInstance = {
    async post(url, body, config) {
      requests.push({url, body, config});
      return {data: {snapshot_id: 'snapshot-123'}};
    },
    async get(url, config) {
      if (url.endsWith('/progress/snapshot-123')) {
        return {data: {status: 'ready'}};
      }
      assert.equal(url.endsWith('/snapshot/snapshot-123'), true);
      assert.equal(config.params.format, 'json');
      return {data: [documentedRecord]};
    },
  };
  const cache = createBrightDataSearchCache({
    db,
    axiosInstance,
    env: {BRIGHTDATA_API_KEY: 'test-secret'},
    clock: () => now,
  });

  const [first, second] = await Promise.all([
    cache.search({query: '  Linen   Shirt '}),
    cache.search({query: 'linen shirt'}),
  ]);
  assert.equal(first.pending, true);
  assert.equal(second.pending, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].config.params.dataset_id, BRIGHTDATA_DATASET_ID);
  assert.equal(requests[0].config.params.limit_per_input, undefined);
  assert.equal(requests[0].body.limit_per_input, 10);
  assert.equal(requests[0].body.input.length, 1);
  assert.equal(requests[0].body.input[0].url, buildShoppingUrl('Linen Shirt'));
  assert.match(requests[0].config.headers.Authorization, /^Bearer /u);

  const poll = await cache.pollPending();
  assert.deepEqual(poll, {checked: 1, pending: 0, ready: 1, failed: 0});
  const cached = await cache.search({query: 'linen shirt'});
  assert.equal(cached.pending, false);
  assert.equal(cached.products.length, 1);
  assert.equal(cached.products[0].numericPrice, 29.99);
  assert.equal(requests.length, 1);

  const stored = [...documents.values()][0];
  assert.equal(stored.status, 'ready');
  assert.equal(stored.expiresAtMs, now + CACHE_TTL_MS);
  assert.ok(!JSON.stringify(stored).includes('test-secret'));
  assert.ok(!JSON.stringify(stored).includes('Linen Shirt'));

  now += CACHE_TTL_MS + 1;
  await cache.search({query: 'linen shirt'});
  assert.equal(requests.length, 2);
});

test('invalid trigger responses enter a cooldown instead of duplicating jobs', async () => {
  const {db, documents} = makeFirestore();
  let posts = 0;
  const cache = createBrightDataSearchCache({
    db,
    axiosInstance: {
      async post() {
        posts += 1;
        return {data: {unexpected: true}};
      },
    },
    env: {BRIGHTDATA_API_KEY: 'test-secret'},
    clock: () => 100000,
  });

  await assert.rejects(cache.search({query: 'denim jacket'}), (error) =>
    error.code === 'PROVIDER_RESPONSE_INVALID');
  await assert.rejects(cache.search({query: 'denim jacket'}), (error) =>
    error.code === 'PROVIDER_UPSTREAM');
  assert.equal(posts, 1);
  assert.equal([...documents.values()][0].lastFailure, 'invalid_trigger_response');
});

test('Bright Data configuration errors never make an upstream request', async () => {
  const {db} = makeFirestore();
  let called = false;
  const cache = createBrightDataSearchCache({
    db,
    axiosInstance: {post: async () => { called = true; }},
    env: {},
  });

  await assert.rejects(cache.search({query: 'boots'}), (error) =>
    error.code === 'PROVIDER_CONFIGURATION');
  assert.equal(called, false);
});

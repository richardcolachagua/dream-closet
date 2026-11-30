const test = require('node:test');
const assert = require('node:assert/strict');
const {rankProducts} = require('../../functions/search/filtering/rankProducts');

test('exact product wording ranks ahead of provider-order noise', () => {
  const providerOrder = [
    {id: 'irrelevant', name: 'White wool sweater'},
    {id: 'partial', name: 'Black denim overshirt'},
    {id: 'match', name: 'Black denim jacket'},
  ];

  assert.deepEqual(
      rankProducts(providerOrder, 'black denim jacket').map(({id}) => id),
      ['match', 'partial', 'irrelevant'],
  );
});

test('ranking matches plural terms and preserves upstream order on ties', () => {
  const providerOrder = [
    {id: 'shorts', name: 'High-waisted black shorts'},
    {id: 'short', name: 'High-waisted black short'},
  ];

  assert.deepEqual(
      rankProducts(providerOrder, 'high waisted black shorts for vacation')
          .map(({id}) => id),
      ['shorts', 'short'],
  );
});

test('unmatched queries retain provider order and do not mutate input', () => {
  const providerOrder = [
    {id: 'first', name: 'Blue shirt'},
    {id: 'second', name: 'Red jacket'},
  ];
  const original = [...providerOrder];

  assert.deepEqual(
      rankProducts(providerOrder, 'linen trousers').map(({id}) => id),
      ['first', 'second'],
  );
  assert.deepEqual(providerOrder, original);
});

test('query-only stop words do not change provider ordering', () => {
  const providerOrder = [{id: 'first'}, {id: 'second'}];
  assert.deepEqual(rankProducts(providerOrder, 'for the'), providerOrder);
});

test('style signals break query-relevance ties without overriding stronger intent', () => {
  const products = [
    {id: 'preferred', name: 'Black dress', brand: 'Aritzia', category: 'dresses'},
    {id: 'other', name: 'Black dress', brand: 'Other', category: 'dresses'},
    {id: 'irrelevant', name: 'White trousers', brand: 'Aritzia'},
  ];

  assert.deepEqual(
      rankProducts(products, 'black dress', {
        brands: ['Aritzia'],
        categories: ['dresses'],
        keywords: ['dress'],
      }).map(({id}) => id),
      ['preferred', 'other', 'irrelevant'],
  );
});

test('explicit query relevance remains stronger than a preferred brand signal', () => {
  const products = [
    {id: 'preferred-brand', name: 'White trousers', brand: 'Aritzia'},
    {id: 'query-match', name: 'Black jacket', brand: 'Other'},
  ];

  assert.deepEqual(
      rankProducts(products, 'black jacket', {
        brands: ['Aritzia'],
        categories: [],
        keywords: [],
      }).map(({id}) => id),
      ['query-match', 'preferred-brand'],
  );
});

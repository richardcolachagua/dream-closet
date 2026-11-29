const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'at',
  'by',
  'for',
  'from',
  'in',
  'into',
  'is',
  'me',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

const words = (value) =>
  String(value || '')
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) || [];

const variants = (word) => {
  const result = new Set([word]);
  if (word.length > 4 && word.endsWith('ies')) {
    result.add(`${word.slice(0, -3)}y`);
  } else if (word.length > 3 && word.endsWith('es') &&
      /(?:s|x|z|ch|sh)es$/.test(word)) {
    result.add(word.slice(0, -2));
  } else if (word.length > 3 && word.endsWith('s') &&
      !word.endsWith('ss')) {
    result.add(word.slice(0, -1));
  }
  return result;
};

const hasMatchingWord = (queryWord, productWords) => {
  const queryVariants = variants(queryWord);
  return productWords.some((productWord) =>
    [...queryVariants].some((variant) => variants(productWord).has(variant)),
  );
};

const scoreProduct = (product, queryWords, normalizedQuery) => {
  const title = words(product?.title || product?.name);
  const brand = words(product?.brand);
  const attributes = words([
    product?.category,
    product?.subcategory,
    product?.color,
    product?.material,
    product?.gender,
  ].flat().join(' '));
  const score = queryWords.reduce((total, word) => {
    if (hasMatchingWord(word, title)) return total + 4;
    if (hasMatchingWord(word, attributes)) return total + 2;
    if (hasMatchingWord(word, brand)) return total + 1;
    return total;
  }, 0);
  const normalizedTitle = title.join(' ');
  const phraseBonus =
    normalizedQuery.length > 0 && normalizedTitle.includes(normalizedQuery) ?
      3 :
      0;
  return score + phraseBonus;
};

const rankProducts = (products = [], query = '') => {
  if (!Array.isArray(products) || !products.length) return [];

  const normalizedQuery = words(query).join(' ');
  const queryWords = [...new Set(words(query))]
      .filter((word) => !STOP_WORDS.has(word));

  if (!queryWords.length) return [...products];

  return products
      .map((product, index) => ({
        product,
        index,
        score: scoreProduct(product, queryWords, normalizedQuery),
      }))
      .sort((left, right) =>
        right.score - left.score || left.index - right.index,
      )
      .map(({product}) => product);
};

module.exports = {rankProducts};

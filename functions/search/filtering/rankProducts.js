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

const personalizationScore = (product, preferences) => {
  const preferredBrands = Array.isArray(preferences?.brands) ?
    preferences.brands :
    [];
  const preferredCategories = Array.isArray(preferences?.categories) ?
    preferences.categories :
    [];
  const preferredKeywords = Array.isArray(preferences?.keywords) ?
    preferences.keywords :
    [];
  const productBrand = words(product?.brand);
  const productCategories = words([
    product?.category,
    product?.subcategory,
  ].flat().join(' '));
  const productWords = words([
    product?.title,
    product?.name,
    product?.brand,
    product?.category,
    product?.subcategory,
  ].flat().join(' '));
  const matches = (preferredValues, productValues) =>
    preferredValues.some((value) =>
      words(value).some((word) => hasMatchingWord(word, productValues)),
    );

  return Math.min(
      4,
      (matches(preferredBrands, productBrand) ? 2 : 0) +
      (matches(preferredCategories, productCategories) ? 1 : 0) +
      (matches(preferredKeywords, productWords) ? 1 : 0),
  );
};

const hasPersonalizationSignals = (preferences) =>
  ['brands', 'categories', 'keywords'].some((key) =>
    Array.isArray(preferences?.[key]) && preferences[key].length > 0,
  );

const rankProducts = (products = [], query = '', preferences = null) => {
  if (!Array.isArray(products) || !products.length) return [];

  const normalizedQuery = words(query).join(' ');
  const queryWords = [...new Set(words(query))]
      .filter((word) => !STOP_WORDS.has(word));
  const personalize = hasPersonalizationSignals(preferences);

  if (!queryWords.length && !personalize) return [...products];

  return products
      .map((product, index) => ({
        product,
        index,
        score: (queryWords.length ?
          scoreProduct(product, queryWords, normalizedQuery) :
          0) * (personalize ? 5 : 1) +
          (personalize ? personalizationScore(product, preferences) : 0),
      }))
      .sort((left, right) =>
        right.score - left.score || left.index - right.index,
      )
      .map(({product}) => product);
};

module.exports = {rankProducts, hasPersonalizationSignals};

const MAX_SAVED_RECORDS = 5;
const MAX_PREFERENCE_VALUES = 24;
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

const words = (value) => String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];

const uniqueValues = (values) => [...new Set(values
    .filter((value) => typeof value === 'string')
    .map((value) => value.trim())
    .filter(Boolean))];

const buildPersonalizationSignals = ({
  profile = {},
  savedItems = [],
  savedSearches = [],
} = {}) => {
  const onboarding = profile?.onboarding || {};
  const profileBrands = Array.isArray(onboarding.brands) ?
    onboarding.brands :
    [];
  const savedBrands = uniqueValues(savedItems.map((item) => item?.brand));
  const categories = uniqueValues(
      Array.isArray(onboarding.categories) ? onboarding.categories : [],
  ).slice(0, MAX_PREFERENCE_VALUES);
  const brands = uniqueValues([
    ...profileBrands,
    ...savedBrands,
  ]).slice(0, MAX_PREFERENCE_VALUES);
  const keywords = uniqueValues([
    ...savedItems.flatMap((item) => words(item?.name)),
    ...savedSearches.flatMap((search) => words(search?.query)),
  ])
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
      .slice(0, MAX_PREFERENCE_VALUES);

  if (!categories.length && !brands.length && !keywords.length) return null;

  return {
    categories,
    brands,
    keywords,
    sources: {
      styleProfile: Boolean(profileBrands.length || categories.length),
      savedActivity: Boolean(
          savedBrands.length || savedSearches.length || savedItems.length,
      ),
    },
  };
};

const createPersonalizationSignalsLoader = ({db}) => {
  if (!db || typeof db.collection !== 'function') {
    throw new TypeError('A Firestore instance is required.');
  }

  return async (uid) => {
    if (typeof uid !== 'string' || !uid || uid.includes('/')) {
      throw new TypeError('A valid user ID is required.');
    }

    const userRef = db.collection('users').doc(uid);
    const readRecent = async (collectionName) => {
      const snapshot = await userRef.collection(collectionName)
          .orderBy('createdAt', 'desc')
          .limit(MAX_SAVED_RECORDS)
          .get();
      return snapshot.docs.map((document) => document.data());
    };

    const [profileSnapshot, savedItems, savedSearches] = await Promise.all([
      userRef.get(),
      readRecent('savedItems'),
      readRecent('savedSearches'),
    ]);

    return buildPersonalizationSignals({
      profile: profileSnapshot.exists ? profileSnapshot.data() : {},
      savedItems,
      savedSearches,
    });
  };
};

module.exports = {
  MAX_SAVED_RECORDS,
  MAX_PREFERENCE_VALUES,
  buildPersonalizationSignals,
  createPersonalizationSignalsLoader,
};

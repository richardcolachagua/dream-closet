import catalog from "../../../shared/data/profileCatalog.json";

export const EMPTY_ONBOARDING = {
  gender: null,
  categories: [],
  brands: [],
  completed: false,
};
export const femaleCategories = catalog.categories.female;
export const maleCategories = catalog.categories.male;
export const categoriesForGender = (gender) => catalog.categories[gender] || [];
export const buildBrandGroupsForGender = (gender) => {
  if (!["female", "male"].includes(gender)) return [];
  return catalog.brandGroups.map((group) => ({
    title: group.title,
    brands: [...new Set([...group.shared, ...group[gender]])],
  }));
};
export const buildOnboardingState = (overrides = {}) => ({
  gender: overrides.gender ?? null,
  categories: Array.isArray(overrides.categories) ? overrides.categories : [],
  brands: Array.isArray(overrides.brands) ? overrides.brands : [],
  completed: overrides.completed === true,
});

export const getOnboardingValidationError = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "Onboarding data must be an object.";
  }
  if (
    Object.keys(value).some(
      (key) => !["gender", "categories", "brands", "completed"].includes(key),
    )
  ) {
    return "Onboarding data contains unsupported fields.";
  }
  if (!["female", "male"].includes(value.gender)) {
    return "Please select how you shop.";
  }
  const categories = categoriesForGender(value.gender);
  const brands = buildBrandGroupsForGender(value.gender).flatMap(
    (group) => group.brands,
  );
  if (
    !Array.isArray(value.categories) ||
    value.categories.length > 60 ||
    new Set(value.categories).size !== value.categories.length ||
    value.categories.some((item) => !categories.includes(item))
  ) {
    return "Select valid, unique categories.";
  }
  if (
    !Array.isArray(value.brands) ||
    value.brands.length > 100 ||
    new Set(value.brands).size !== value.brands.length ||
    value.brands.some((item) => !brands.includes(item))
  ) {
    return "Select valid, unique brands.";
  }
  if (typeof value.completed !== "boolean") {
    return "Onboarding completion status must be a boolean.";
  }
  if (value.completed && value.categories.length === 0) {
    return "Select at least one category.";
  }
  return null;
};

export const validateOnboarding = (value) => {
  const error = getOnboardingValidationError(value);
  if (error) {
    throw new Error(error);
  }
  return buildOnboardingState(value);
};

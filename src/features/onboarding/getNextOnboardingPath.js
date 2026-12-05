import { ROUTES } from "../../app/routes/routePaths";
import { getOnboardingValidationError } from "./utils/onboardingSchema";

export const getNextOnboardingPath = (onboarding) => {
  if (!["female", "male"].includes(onboarding?.gender)) {
    return ROUTES.ONBOARDING_GENDER;
  }

  const categoriesError = getOnboardingValidationError({
    gender: onboarding.gender,
    categories: onboarding.categories,
    brands: [],
    completed: false,
  });
  if (categoriesError || onboarding.categories.length === 0) {
    return ROUTES.ONBOARDING_CATEGORIES;
  }

  const brandsError = getOnboardingValidationError({
    gender: onboarding.gender,
    categories: onboarding.categories,
    brands: onboarding.brands,
    completed: false,
  });
  if (brandsError) {
    return ROUTES.ONBOARDING_BRANDS;
  }

  if (isOnboardingComplete(onboarding)) {
    return ROUTES.SEARCH;
  }

  return ROUTES.ONBOARDING_BRANDS;
};

export const isOnboardingComplete = (onboarding) =>
  onboarding?.completed === true &&
  getOnboardingValidationError(onboarding) === null;

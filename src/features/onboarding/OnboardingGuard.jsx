import { Alert, Box } from "@mui/material";
import { Navigate, useLocation } from "react-router-dom";
import { useOnboardingStatus } from "./useOnboardingStatus";
import { useAuth } from "../auth/AuthContext";
import AppLoadingScreen from "../home/components/AppLoadingScreen";
import {
  ROUTES,
  buildCurrentPath,
  isOnboardingRoute,
} from "../../app/routes/routePaths";
import {
  getNextOnboardingPath,
  isOnboardingComplete,
} from "./getNextOnboardingPath";

export const OnboardingGuard = ({ children }) => {
  const location = useLocation();

  const { loading: authLoading, isRegistered } = useAuth();

  const {
    onboarding,
    loading: onboardingLoading,
    error,
    hasProfile,
    hasName,
  } = useOnboardingStatus();

  if (authLoading) {
    return <AppLoadingScreen />;
  }

  if (!isRegistered) {
    return <>{children}</>;
  }

  if (onboardingLoading) {
    return <AppLoadingScreen />;
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          We couldn’t load your onboarding status. Please reload the page. If
          the problem continues, sign out and sign in again.
        </Alert>
      </Box>
    );
  }

  const currentPath = buildCurrentPath(location);

  if (!hasProfile) {
    return (
      <Navigate
        to={ROUTES.SETTINGS}
        replace
        state={{ from: currentPath }}
      />
    );
  }

  const currentlyOnProfileStep =
    location.pathname === ROUTES.ONBOARDING_PROFILE;
  const currentlyInOnboarding = isOnboardingRoute(location.pathname);

  if (!hasName && !currentlyOnProfileStep) {
    return (
      <Navigate
        to={ROUTES.ONBOARDING_PROFILE}
        replace
        state={{ from: currentPath }}
      />
    );
  }

  const completed = isOnboardingComplete(onboarding);

  if (hasName && completed && currentlyInOnboarding) {
    return <Navigate to={ROUTES.SEARCH} replace />;
  }

  if (hasName && currentlyOnProfileStep) {
    return (
      <Navigate
        to={completed ? ROUTES.SEARCH : getNextOnboardingPath(onboarding)}
        replace
      />
    );
  }

  if (!completed && !currentlyInOnboarding) {
    return (
      <Navigate
        to={getNextOnboardingPath(onboarding)}
        replace
        state={{ from: currentPath }}
      />
    );
  }

  return <>{children}</>;
};

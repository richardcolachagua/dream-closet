import React from "react";
import { render, screen } from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useOnboardingStatus } from "./useOnboardingStatus";
import { OnboardingGuard } from "./OnboardingGuard";

jest.mock("../auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("./useOnboardingStatus", () => ({
  useOnboardingStatus: jest.fn(),
}));

const LocationProbe = () => {
  const location = useLocation();
  return (
    <output data-testid="location">
      {JSON.stringify({ pathname: location.pathname, state: location.state })}
    </output>
  );
};

const renderRoutes = (initialPath, onboarding, { hasProfile = true } = {}) => {
  useAuth.mockReturnValue({ loading: false, isRegistered: true });
  useOnboardingStatus.mockReturnValue({
    onboarding,
    loading: false,
    error: null,
    hasProfile,
  });

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        {[
          "/searchpage",
          "/saved-items-and-searches",
          "/onboarding/gender",
          "/onboarding/categories",
          "/onboarding/brands",
        ].map((path) => (
          <Route
            key={path}
            path={path}
            element={
              <OnboardingGuard>
                <p>{path}</p>
                <LocationProbe />
              </OnboardingGuard>
            }
          />
        ))}
        <Route path="/settingspage" element={<p>Settings recovery</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

test.each([
  [
    { completed: false, gender: null, categories: [], brands: [] },
    "/onboarding/gender",
  ],
  [
    { completed: false, gender: "women", categories: [], brands: [] },
    "/onboarding/categories",
  ],
  [
    {
      completed: false,
      gender: "women",
      categories: ["tops"],
      brands: [],
    },
    "/onboarding/brands",
  ],
])("incomplete onboarding redirects to the next required step", (onboarding, nextPath) => {
  renderRoutes("/saved-items-and-searches", onboarding);

  expect(screen.getByText(nextPath)).toBeTruthy();
  expect(screen.getByTestId("location").textContent).toContain(
    '"from":"/saved-items-and-searches"',
  );
});

test("a completed user visiting onboarding is sent to search", () => {
  renderRoutes("/onboarding/brands", {
    completed: true,
    gender: "women",
    categories: ["tops"],
    brands: ["brand-a"],
  });

  expect(screen.getByText("/searchpage")).toBeTruthy();
});

test("a completed user can access protected pages", () => {
  renderRoutes("/saved-items-and-searches", {
    completed: true,
    gender: "women",
    categories: ["tops"],
    brands: ["brand-a"],
  });

  expect(screen.getByText("/saved-items-and-searches")).toBeTruthy();
});

test("a registered user with no profile is directed to settings recovery", () => {
  renderRoutes(
    "/searchpage",
    { completed: false, gender: null, categories: [], brands: [] },
    { hasProfile: false },
  );

  expect(screen.getByText("Settings recovery")).toBeTruthy();
});

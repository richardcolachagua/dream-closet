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

const renderRoutes = (
  initialPath,
  onboarding,
  { hasProfile = true, hasName = true } = {},
) => {
  useAuth.mockReturnValue({ loading: false, isRegistered: true });
  useOnboardingStatus.mockReturnValue({
    onboarding,
    loading: false,
    error: null,
    hasProfile,
    hasName,
  });

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        {[
          "/searchpage",
          "/saved-items-and-searches",
          "/onboarding/profile",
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
    { completed: false, gender: "female", categories: [], brands: [] },
    "/onboarding/categories",
  ],
  [
    {
      completed: false,
      gender: "female",
      categories: ["Dresses"],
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
    gender: "female",
    categories: ["Dresses"],
    brands: [],
  });

  expect(screen.getByText("/searchpage")).toBeTruthy();
});

test("a completed user can access protected pages", () => {
  renderRoutes("/saved-items-and-searches", {
    completed: true,
    gender: "female",
    categories: ["Dresses"],
    brands: [],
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

test("a registered user without both names must complete the profile onboarding step", () => {
  renderRoutes(
    "/searchpage",
    {
      completed: true,
      gender: "female",
      categories: ["Dresses"],
      brands: [],
    },
    { hasName: false },
  );

  expect(screen.getByText("/onboarding/profile")).toBeTruthy();
  expect(screen.getByTestId("location").textContent).toContain(
    '"from":"/searchpage"',
  );
});

test("a completed user without names can remain on the required profile step", () => {
  renderRoutes(
    "/onboarding/profile",
    {
      completed: true,
      gender: "female",
      categories: ["Dresses"],
      brands: [],
    },
    { hasName: false },
  );

  expect(screen.getByText("/onboarding/profile")).toBeTruthy();
});

test("a user with names visiting the profile step proceeds to their next step", () => {
  renderRoutes("/onboarding/profile", {
    completed: false,
    gender: null,
    categories: [],
    brands: [],
  });

  expect(screen.getByText("/onboarding/gender")).toBeTruthy();
});

test("legacy non-canonical gender is routed back to gender selection", () => {
  renderRoutes("/searchpage", {
    completed: false,
    gender: "women",
    categories: ["Dresses"],
    brands: [],
  });

  expect(screen.getByText("/onboarding/gender")).toBeTruthy();
});

test("malformed completed onboarding cannot bypass required steps", () => {
  renderRoutes("/saved-items-and-searches", {
    completed: true,
    gender: "female",
    categories: [],
    brands: [],
  });

  expect(screen.getByText("/onboarding/categories")).toBeTruthy();
});

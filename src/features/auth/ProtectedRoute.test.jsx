import React from "react";
import { render, screen } from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useAuth } from "./AuthContext";
import { ProtectedRoute } from "./ProtectedRoute";

jest.mock("./AuthContext", () => ({
  useAuth: jest.fn(),
}));

const LocationProbe = () => {
  const location = useLocation();
  return (
    <output data-testid="location">
      {JSON.stringify({ pathname: location.pathname, state: location.state })}
    </output>
  );
};

const renderRoutes = (initialPath, authState) => {
  useAuth.mockReturnValue(authState);

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/searchpage"
          element={
            <ProtectedRoute>
              <p>Search page</p>
            </ProtectedRoute>
          }
        />
        <Route
          path="/loginpage"
          element={
            <ProtectedRoute inverse>
              <p>Login page</p>
              <LocationProbe />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settingspage"
          element={
            <ProtectedRoute allowMissingProfile>
              <p>Settings recovery</p>
              <LocationProbe />
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
};

const guestState = {
  loading: false,
  isRegistered: false,
  profileLoading: false,
};

test.each([
  ["a guest", undefined],
  ["an anonymous visitor", { uid: "visitor-1", isAnonymous: true }],
])("%s is sent to login with the requested protected path", (_label, user) => {
  renderRoutes("/searchpage?query=coat#results", { ...guestState, user });

  expect(screen.getByText("Login page")).toBeTruthy();
  expect(screen.getByTestId("location").textContent).toContain(
    '"from":"/searchpage?query=coat#results"',
  );
});

test("a registered user visiting login returns to search", () => {
  renderRoutes("/loginpage", {
    loading: false,
    isRegistered: true,
    hasProfile: true,
    profileLoading: false,
    profileError: null,
  });

  expect(screen.getByText("Search page")).toBeTruthy();
});

test("a registered account missing its profile is directed to settings recovery", () => {
  renderRoutes("/searchpage", {
    loading: false,
    isRegistered: true,
    hasProfile: false,
    profileLoading: false,
    profileError: null,
  });

  expect(screen.getByText("Settings recovery")).toBeTruthy();
  expect(screen.getByTestId("location").textContent).toContain(
    '"from":"/searchpage"',
  );
});

test("a registered account without a profile cannot remain on a guest-only route", () => {
  renderRoutes("/loginpage", {
    loading: false,
    isRegistered: true,
    hasProfile: false,
    profileLoading: false,
    profileError: null,
  });

  expect(screen.getByText("Settings recovery")).toBeTruthy();
});

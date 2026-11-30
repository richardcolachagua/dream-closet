import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ROUTES } from "../../../app/routes/routePaths";
import { useAuth } from "../../auth/AuthContext";
import HomePage from "./HomePage";

jest.mock("../../auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("../../../shared/ui/navigation/PublicHeader.jsx", () => () => null);
jest.mock("../../../shared/ui/navigation/Footer.jsx", () => () => null);
jest.mock("../components/SearchHeroDemo.jsx", () => () => null);
jest.mock("../components/ValuePropsSection.jsx", () => () => null);
jest.mock("../components/HowItWorksSection.jsx", () => () => null);
jest.mock("../components/RetailerTrustSection.jsx", () => () => null);
jest.mock("../components/PersonalizationSection.jsx", () => () => null);

const renderHome = (authState, initialEntry = ROUTES.HOME) => {
  useAuth.mockReturnValue(authState);
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <HomePage />
    </MemoryRouter>,
  );
};

test("registered users get a direct search action instead of account creation", () => {
  renderHome({ isRegistered: true, loading: false });

  expect(
    screen.getByRole("link", { name: "Open your search" }).getAttribute("href"),
  ).toBe(ROUTES.SEARCH);
  expect(screen.queryByRole("link", { name: "Create your account" })).toBeNull();
});

test("guests retain the free-search and signup entry points", () => {
  renderHome({ isRegistered: false, loading: false });

  expect(
    screen.getByRole("link", { name: "Try a free search" }).getAttribute("href"),
  ).toBe(ROUTES.FREE_SEARCH);
  expect(
    screen.getByRole("link", { name: "Create your account" }).getAttribute("href"),
  ).toBe(ROUTES.SIGNUP);
});

test("the homepage waits for restored auth state before showing account actions", () => {
  renderHome({ isRegistered: false, loading: true });

  expect(screen.queryByRole("link", { name: "Try a free search" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Create your account" })).toBeNull();
});

test("the homepage confirms account outcomes returned by logout and deletion", async () => {
  renderHome(
    { isRegistered: false, loading: false },
    {
      pathname: ROUTES.HOME,
      state: {
        accountNotice: {
          severity: "success",
          message: "Your account has been deleted and you’ve been signed out.",
        },
      },
    },
  );

  expect(
    await screen.findByText(/your account has been deleted/i),
  ).toBeTruthy();
});

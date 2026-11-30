import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ROUTES } from "../../../app/routes/routePaths";
import { useAuth } from "../../auth/AuthContext";
import { ensureVisitorSession } from "../services/searchSession";
import FreeSearchPage from "./FreeSearchPage";

jest.mock("../../auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("../services/searchSession", () => ({
  ensureVisitorSession: jest.fn(),
  searchIdentity: jest.fn((user) => user.uid),
}));
jest.mock("../components/CallableSearchWorkspace", () => ({
  __esModule: true,
  default: ({ user }) => <p>Free search for {user.uid}</p>,
}));

const renderFreeSearch = () =>
  render(
    <MemoryRouter initialEntries={[ROUTES.FREE_SEARCH]}>
      <Routes>
        <Route path={ROUTES.FREE_SEARCH} element={<FreeSearchPage />} />
        <Route path={ROUTES.SEARCH} element={<p>Registered search</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  ensureVisitorSession.mockResolvedValue(undefined);
});

test("an anonymous visitor can use free search without starting another session", () => {
  const user = { uid: "visitor-1", isAnonymous: true };
  useAuth.mockReturnValue({
    user,
    loading: false,
    isRegistered: false,
  });

  renderFreeSearch();

  expect(screen.getByText("Free search for visitor-1")).toBeTruthy();
  expect(ensureVisitorSession).not.toHaveBeenCalled();
});

test("a guest starts an anonymous session before using free search", () => {
  useAuth.mockReturnValue({
    user: null,
    loading: false,
    isRegistered: false,
  });

  renderFreeSearch();

  expect(screen.getByText(/Preparing visitor search/)).toBeTruthy();
  expect(ensureVisitorSession).toHaveBeenCalledTimes(1);
});

test("a registered user is redirected from free search to registered search", () => {
  useAuth.mockReturnValue({
    user: { uid: "user-1" },
    loading: false,
    isRegistered: true,
  });

  renderFreeSearch();

  expect(screen.getByText("Registered search")).toBeTruthy();
});

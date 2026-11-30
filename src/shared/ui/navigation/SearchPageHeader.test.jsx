import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { signOut } from "firebase/auth";
import { ROUTES } from "../../../app/routes/routePaths";
import SearchPageHeader from "./SearchPageHeader";

jest.mock("firebase/auth", () => ({
  signOut: jest.fn(),
}));
jest.mock("../../../backend/firebase/firebase", () => ({
  auth: {},
}));

const HomeNotice = () => {
  const location = useLocation();
  return (
    <output data-testid="account-notice">
      {JSON.stringify(location.state?.accountNotice)}
    </output>
  );
};

test("authenticated navigation offers a direct route back to search", () => {
  render(
    <MemoryRouter>
      <SearchPageHeader />
    </MemoryRouter>,
  );

  const searchLink = screen.getByRole("link", { name: "Search" });
  expect(searchLink.getAttribute("href")).toBe(ROUTES.SEARCH);
});

test("sign-out confirms success after returning home", async () => {
  signOut.mockResolvedValue(undefined);

  render(
    <MemoryRouter initialEntries={[ROUTES.SEARCH]}>
      <Routes>
        <Route path={ROUTES.SEARCH} element={<SearchPageHeader />} />
        <Route path={ROUTES.HOME} element={<HomeNotice />} />
      </Routes>
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Log out" }));

  await waitFor(() => {
    expect(screen.getByTestId("account-notice").textContent).toContain(
      "You’ve been signed out.",
    );
  });
});

test("sign-out failures explain how to recover", async () => {
  signOut.mockRejectedValue(new Error("offline"));

  render(
    <MemoryRouter>
      <SearchPageHeader />
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Log out" }));

  expect(
    await screen.findByText(/check your connection and try again/i),
  ).toBeTruthy();
});

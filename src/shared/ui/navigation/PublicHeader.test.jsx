import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useAuth } from "../../../features/auth/AuthContext";
import PublicHeader from "./PublicHeader";
import SearchPageHeader from "./SearchPageHeader";

jest.mock("../../../features/auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("./SearchPageHeader", () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

const renderHeader = () =>
  render(
    <MemoryRouter>
      <PublicHeader />
    </MemoryRouter>,
  );

test("shows authenticated navigation instead of guest actions when signed in", () => {
  useAuth.mockReturnValue({ isRegistered: true, loading: false });

  renderHeader();

  expect(SearchPageHeader).toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Sign Up" })).toBeNull();
});

test("does not show guest actions until auth state has loaded", () => {
  useAuth.mockReturnValue({ isRegistered: false, loading: true });

  const { rerender } = renderHeader();

  expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Sign Up" })).toBeNull();

  useAuth.mockReturnValue({ isRegistered: false, loading: false });
  rerender(
    <MemoryRouter>
      <PublicHeader />
    </MemoryRouter>,
  );

  expect(screen.getByRole("link", { name: "Login" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Sign Up" })).toBeTruthy();
});

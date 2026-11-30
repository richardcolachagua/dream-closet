import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ROUTES } from "../../../app/routes/routePaths";
import SearchPageHeader from "./SearchPageHeader";

jest.mock("firebase/auth", () => ({
  signOut: jest.fn(),
}));
jest.mock("../../../backend/firebase/firebase", () => ({
  auth: {},
}));

test("authenticated navigation offers a direct route back to search", () => {
  render(
    <MemoryRouter>
      <SearchPageHeader />
    </MemoryRouter>,
  );

  const searchLink = screen.getByRole("link", { name: "Search" });
  expect(searchLink.getAttribute("href")).toBe(ROUTES.SEARCH);
});

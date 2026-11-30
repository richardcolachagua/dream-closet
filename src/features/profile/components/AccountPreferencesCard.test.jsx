import { render, screen } from "@testing-library/react";
import AccountPreferencesCard from "./AccountPreferencesCard";

test("email updates control has an explicit accessible switch label", () => {
  render(<AccountPreferencesCard onSave={jest.fn()} />);

  expect(
    screen.getByRole("switch", {
      name: "Receive optional marketing and product news",
    }).checked,
  ).toBe(true);
});

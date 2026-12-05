import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AccountPreferencesCard from "./AccountPreferencesCard";

test("email updates control has an explicit accessible switch label", () => {
  render(<AccountPreferencesCard onSave={jest.fn()} />);

  expect(
    screen.getByRole("switch", {
      name: "Receive optional marketing and product news",
    }).checked,
  ).toBe(true);
});

test("confirms successful preference saves", async () => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  render(<AccountPreferencesCard onSave={onSave} />);

  fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));

  expect(await screen.findByText("Preferences updated.")).toBeTruthy();
  expect(onSave).toHaveBeenCalledWith({ emailOptIn: true });
});

test("shows retry guidance when preference saving fails", async () => {
  const onSave = jest.fn().mockRejectedValue(new Error("offline"));
  render(<AccountPreferencesCard onSave={onSave} />);

  fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));

  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toMatch(
      /couldn’t save your preferences.*try again/i,
    );
  });
});

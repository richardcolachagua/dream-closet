import { fireEvent, render, screen } from "@testing-library/react";
import FilterSection from "./FilterSection";

test("filter options expose pressed state and remain operable", () => {
  const onToggle = jest.fn();

  render(
    <FilterSection
      title="Category"
      options={["Dresses", "Tops"]}
      selectedValues={["Dresses"]}
      onToggle={onToggle}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Dresses" }).getAttribute("aria-pressed"),
  ).toBe("true");
  expect(
    screen.getByRole("button", { name: "Tops" }).getAttribute("aria-pressed"),
  ).toBe("false");

  fireEvent.click(screen.getByRole("button", { name: "Tops" }));

  expect(onToggle).toHaveBeenCalledWith("Tops");
});

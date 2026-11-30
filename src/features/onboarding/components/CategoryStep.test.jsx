import { fireEvent, render, screen } from "@testing-library/react";
import CategoryStep from "./CategoryStep";

test("category selections expose state and are disabled while saving", () => {
  const onToggleCategory = jest.fn();

  render(
    <CategoryStep
      categories={["Dresses"]}
      selectedCategories={["Dresses"]}
      onToggleCategory={onToggleCategory}
      loading
    />,
  );

  const category = screen.getByRole("button", { name: "Dresses" });
  expect(category.getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(category);

  expect(onToggleCategory).not.toHaveBeenCalled();
});

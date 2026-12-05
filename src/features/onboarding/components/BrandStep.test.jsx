import { fireEvent, render, screen } from "@testing-library/react";
import BrandStep from "./BrandStep";

test("brand selections expose state and are disabled while saving", () => {
  const onToggleBrand = jest.fn();

  render(
    <BrandStep
      brandGroups={[{ title: "Everyday", brands: ["COS"] }]}
      selectedBrands={["COS"]}
      onToggleBrand={onToggleBrand}
      loading
    />,
  );

  const brand = screen.getByRole("button", { name: "COS" });
  expect(brand.getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(brand);

  expect(onToggleBrand).not.toHaveBeenCalled();
});

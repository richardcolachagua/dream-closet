import { render, screen } from "@testing-library/react";
import OnboardingProgress from "./OnboardingProgress";

test("announces the current onboarding progress to assistive technology", () => {
  render(<OnboardingProgress currentStep={2} />);
  const progressBar = screen.getByRole("progressbar", {
    name: "Onboarding progress",
  });

  expect(progressBar.getAttribute("aria-valuenow")).toBe("75");
  expect(screen.getByText("Step 3 of 4")).toBeTruthy();
});

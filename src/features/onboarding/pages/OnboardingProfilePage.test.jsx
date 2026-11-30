import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { httpsCallable } from "firebase/functions";
import OnboardingProfilePage from "./OnboardingProfilePage";

jest.mock("../../auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("firebase/functions", () => ({
  httpsCallable: jest.fn(),
}));
jest.mock("../../../backend/firebase/firebase", () => ({
  functions: {},
}));

const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
};

const profileStepTree = () => (
  <MemoryRouter initialEntries={["/onboarding/profile"]}>
    <Routes>
      <Route path="/onboarding/profile" element={<OnboardingProfilePage />} />
      <Route path="*" element={<LocationProbe />} />
    </Routes>
  </MemoryRouter>
);
const renderProfileStep = () => render(profileStepTree());

beforeEach(() => {
  useAuth.mockReturnValue({
    user: { uid: "user-1", displayName: "Riley Hart", isAnonymous: false },
    profile: {
      firstName: "",
      lastName: "",
      onboarding: { completed: false, gender: null, categories: [], brands: [] },
    },
  });
});

test("requires both names and saves normalized values before continuing", async () => {
  const saveProfile = jest.fn().mockResolvedValue({ data: {} });
  httpsCallable.mockReturnValue(saveProfile);

  const view = renderProfileStep();

  expect(screen.getByLabelText(/first name/i).value).toBe("Riley");
  expect(screen.getByLabelText(/last name/i).value).toBe("Hart");
  fireEvent.change(screen.getByLabelText(/first name/i), {
    target: { value: "  Riley   " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  await waitFor(() => {
    expect(saveProfile).toHaveBeenCalledWith({
      firstName: "Riley",
      lastName: "Hart",
    });
  });
  expect(
    await screen.findByText(/name saved. your profile is syncing/i),
  ).toBeTruthy();

  useAuth.mockReturnValue({
    user: { uid: "user-1", displayName: "Riley Hart", isAnonymous: false },
    profile: {
      firstName: "Riley",
      lastName: "Hart",
      onboarding: { completed: false, gender: null, categories: [], brands: [] },
    },
  });
  view.rerender(profileStepTree());

  await waitFor(() => {
    expect(screen.getByTestId("location").textContent).toBe(
      "/onboarding/gender",
    );
  });
});

test("shows a clear recovery message if the name update fails", async () => {
  httpsCallable.mockReturnValue(
    jest.fn().mockRejectedValue(new Error("Please try again later.")),
  );

  renderProfileStep();
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  expect(
    await screen.findByText("Please try again later."),
  ).toBeTruthy();
  expect(screen.getByLabelText(/first name/i).disabled).toBe(false);
});

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { createCheckoutSession } from "../services/billingService";
import PricingPage from "./PricingPage";

jest.mock("../../auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("../services/billingService", () => ({
  ENABLE_BILLING: true,
  createCheckoutSession: jest.fn(),
}));
jest.mock("../../../backend/firebase/firebase", () => ({
  auth: { currentUser: { uid: "anonymous-1", isAnonymous: true } },
}));
jest.mock("../../../shared/ui/navigation/PublicHeader", () => () => null);
jest.mock("../components/PricingSection", () => ({
  __esModule: true,
  default: ({ onSelectTier }) => (
    <button onClick={() => onSelectTier({ id: "pro" })}>Select Pro</button>
  ),
}));
jest.mock("../components/PricingFeatureComparison", () => () => null);
jest.mock("../components/PricingFaq", () => () => null);

const SignupLocationProbe = () => {
  const location = useLocation();
  return <output data-testid="signup-location">{JSON.stringify(location.state)}</output>;
};

test("anonymous users are sent to signup rather than checkout", () => {
  useAuth.mockReturnValue({ isRegistered: false, loading: false });

  render(
    <MemoryRouter initialEntries={["/pricing"]}>
      <Routes>
        <Route path="/pricing" element={<PricingPage />} />
        <Route
          path="/signuppage"
          element={
            <>
              <p>Signup page</p>
              <SignupLocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Select Pro" }));

  expect(screen.getByText("Signup page")).toBeTruthy();
  expect(screen.getByTestId("signup-location").textContent).toContain(
    '"/searchpage"',
  );
  expect(createCheckoutSession).not.toHaveBeenCalled();
});

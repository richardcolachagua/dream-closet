import React from "react";
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import {
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth } from "../../../backend/firebase/firebase";
import DeleteAccountCard from "./DeleteAccountCard";

jest.mock("firebase/auth", () => ({
  EmailAuthProvider: { credential: jest.fn(() => ({})) },
  GoogleAuthProvider: jest.fn(),
  reauthenticateWithPopup: jest.fn(),
  reauthenticateWithCredential: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock("firebase/functions", () => ({
  httpsCallable: jest.fn(),
}));
jest.mock("../../../backend/firebase/firebase", () => ({
  auth: { currentUser: null },
  functions: {},
}));

const HomeNotice = () => {
  const location = useLocation();
  return (
    <output data-testid="account-notice">
      {JSON.stringify(location.state?.accountNotice)}
    </output>
  );
};

const renderDeletionCard = () =>
  render(
    <MemoryRouter initialEntries={["/settingspage"]}>
      <Routes>
        <Route path="/settingspage" element={<DeleteAccountCard />} />
        <Route path="/homepage" element={<HomeNotice />} />
      </Routes>
    </MemoryRouter>,
  );

const confirmDeletion = () => {
  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  fireEvent.change(screen.getByLabelText(/current password/i), {
    target: { value: "correct-password" },
  });
  fireEvent.change(screen.getByLabelText(/type "delete" to confirm/i), {
    target: { value: "DELETE" },
  });
};

test("labels the deletion dialog and restores focus when dismissed", async () => {
  renderDeletionCard();
  const trigger = screen.getByRole("button", { name: "Delete my account" });

  act(() => trigger.focus());
  fireEvent.click(trigger);

  const dialog = await screen.findByRole("dialog", {
    name: "Confirm account deletion",
  });
  expect(dialog).toHaveAttribute("aria-modal", "true");

  fireEvent.click(screen.getByRole("button", { name: "Keep my account" }));

  await waitFor(() => expect(trigger).toHaveFocus());
});

beforeEach(() => {
  auth.currentUser = {
    uid: "user-1",
    email: "riley@example.com",
    providerData: [{ providerId: "password" }],
    getIdToken: jest.fn().mockResolvedValue("token"),
  };
  reauthenticateWithCredential.mockResolvedValue(undefined);
  reauthenticateWithPopup.mockResolvedValue(undefined);
  signOut.mockResolvedValue(undefined);
  httpsCallable.mockReset();
});

test("confirms successful deletion and sign-out", async () => {
  const deleteAccount = jest.fn().mockResolvedValue(undefined);
  httpsCallable.mockReturnValue(deleteAccount);
  renderDeletionCard();

  confirmDeletion();
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

  await waitFor(() => {
    expect(screen.getByTestId("account-notice").textContent).toContain(
      "Your account has been deleted",
    );
  });
  expect(deleteAccount).toHaveBeenCalledTimes(1);
});

test("reauthenticates Google accounts before calling deletion", async () => {
  const user = {
    uid: "google-user",
    providerData: [{ providerId: "google.com" }],
    getIdToken: jest.fn().mockResolvedValue("fresh-token"),
  };
  auth.currentUser = user;
  const deleteAccount = jest.fn().mockResolvedValue(undefined);
  httpsCallable.mockReturnValue(deleteAccount);
  renderDeletionCard();

  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  fireEvent.change(screen.getByLabelText(/type "delete" to confirm/i), {
    target: { value: "DELETE" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

  await waitFor(() => expect(deleteAccount).toHaveBeenCalledTimes(1));
  expect(reauthenticateWithPopup).toHaveBeenCalledWith(
    user,
    expect.any(GoogleAuthProvider),
  );
  expect(user.getIdToken).toHaveBeenCalledWith(true);
});

test.each([
  [
    "unsupported provider",
    {
      uid: "github-user",
      isAnonymous: false,
      providerData: [{ providerId: "github.com" }],
    },
    /does not support account deletion/i,
  ],
  [
    "anonymous provider",
    {
      uid: "anonymous-user",
      isAnonymous: true,
      providerData: [{ providerId: "anonymous" }],
    },
    /anonymous accounts cannot be deleted here/i,
  ],
])("%s is clearly blocked in the deletion UI", (_label, user, message) => {
  auth.currentUser = user;
  renderDeletionCard();

  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  fireEvent.change(screen.getByLabelText(/type "delete" to confirm/i), {
    target: { value: "DELETE" },
  });

  expect(
    screen.getAllByRole("alert").some((alert) => message.test(alert.textContent)),
  ).toBe(true);
  expect(screen.getByRole("button", { name: "Delete account" })).toBeDisabled();
});

test("explains partial deletion and offers a retry", async () => {
  const partialFailure = new Error("Some records could not be removed.");
  partialFailure.details = { deletionPending: true };
  const deleteAccount = jest
    .fn()
    .mockRejectedValueOnce(partialFailure)
    .mockResolvedValueOnce(undefined);
  httpsCallable.mockReturnValue(deleteAccount);
  renderDeletionCard();

  confirmDeletion();
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));

  expect(
    await screen.findByText(/deletion is in progress or partially complete/i),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Retry deletion" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Retry deletion" }));

  await waitFor(() => {
    expect(screen.getByTestId("account-notice").textContent).toContain(
      "Your account has been deleted",
    );
  });
  expect(deleteAccount).toHaveBeenNthCalledWith(2, {
    resumePendingDeletion: true,
  });
});

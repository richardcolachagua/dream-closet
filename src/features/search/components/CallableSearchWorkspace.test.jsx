import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import CallableSearchWorkspace from "./CallableSearchWorkspace";
import { useCallableSearch } from "../hooks/useCallableSearch";
import { consumeVoiceGreetingPending } from "../services/voiceGreetingSession";

jest.mock("../hooks/useCallableSearch", () => ({
  useCallableSearch: jest.fn(),
  searchErrorMessage: jest.fn(() => "error"),
}));

jest.mock("../services/searchSession", () => ({
  searchIdentity: () => "alice:registered",
}));
jest.mock("../services/voiceGreetingSession", () => ({
  consumeVoiceGreetingPending: jest.fn(),
}));

jest.mock("../../saved/savedDataService", () => ({
  saveItem: jest.fn(),
  saveSearch: jest.fn(),
}));

jest.mock("../../../shared/ui/navigation/PublicHeader", () => () => null);
jest.mock("../../../shared/ui/navigation/SearchPageHeader", () => () => null);
jest.mock("../../../shared/ui/navigation/Footer", () => () => null);
jest.mock("../filters/FilterDrawer", () => () => null);
jest.mock("./VoiceGreetingButton", () => ({
  __esModule: true,
  default: ({ autoSpeak, onAddName }) => (
    <>
      <span data-testid="voice-mode">{autoSpeak ? "auto" : "manual"}</span>
      <button onClick={onAddName}>Add your name</button>
    </>
  ),
}));

const user = { uid: "alice", isAnonymous: false };

const buildSearch = (overrides = {}) => ({
  response: null,
  quota: { remaining: 5, unlimited: false },
  loading: false,
  quotaLoading: false,
  error: null,
  hasSearched: false,
  lastPayload: null,
  responsePayload: null,
  submit: jest.fn(),
  refine: jest.fn(),
  retry: jest.fn(),
  refreshQuota: jest.fn(),
  ...overrides,
});

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location">{location.pathname + location.search}</div>
  );
}

const renderAt = (
  url,
  profile = { onboarding: { gender: "" } },
) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <CallableSearchWorkspace
        user={user}
        profile={profile}
      />
      <LocationProbe />
    </MemoryRouter>,
  );

describe("deep link to a later results page", () => {
  let search;

  beforeEach(() => {
    search = buildSearch();
    useCallableSearch.mockReturnValue(search);
    consumeVoiceGreetingPending.mockReturnValue(false);
  });

  test("restores the form, strips page, and does not run a search", async () => {
    renderAt("/searchpage?query=blue+and+white+sweater&page=2");

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).not.toContain("page=");
    });

    expect(screen.getByTestId("location").textContent).toContain(
      "query=blue+and+white+sweater",
    );
    expect(screen.getByLabelText(/what are you looking for/i).value).toBe(
      "blue and white sweater",
    );
    expect(search.submit).not.toHaveBeenCalled();
    expect(search.refine).not.toHaveBeenCalled();
    expect(search.retry).not.toHaveBeenCalled();
  });

  test("shows the restored-search hint", () => {
    renderAt("/searchpage?query=blue+sweater&page=2");

    expect(
      screen.getByText(/aren't saved|restored from the link/i),
    ).toBeTruthy();
  });

  test("leaves a URL without page unchanged", async () => {
    renderAt("/searchpage?query=blue+sweater");

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toBe(
        "/searchpage?query=blue+sweater",
      );
    });
    expect(search.submit).not.toHaveBeenCalled();
  });

  test("explains that personalization influences but does not filter results", () => {
    search = buildSearch({
      response: {
        results: [],
        total: 0,
        personalization: {
          applied: true,
          sources: { styleProfile: true, savedActivity: true },
        },
      },
      hasSearched: true,
      responsePayload: {
        query: "black dress",
        filters: {},
        sort: "relevance",
        page: 1,
      },
    });
    useCallableSearch.mockReturnValue(search);

    renderAt("/searchpage");

    expect(
      screen.getByText(/influence relevance order; they don't filter out/i),
    ).toBeTruthy();
  });

  test("routes a user without a first name to profile setup", async () => {
    search = buildSearch();
    useCallableSearch.mockReturnValue(search);

    renderAt("/searchpage");

    fireEvent.click(screen.getByRole("button", { name: "Add your name" }));

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toBe(
        "/onboarding/profile",
      );
    });
  });

  test("shows the registered user's name outside the voice control", () => {
    renderAt("/searchpage", {
      firstName: "James",
      onboarding: { gender: "" },
    });

    expect(screen.getByText("James's closet")).toBeTruthy();
    expect(screen.getByTestId("voice-mode")).toBeTruthy();
  });

  test("autoplays the greeting only when a login left one pending", async () => {
    consumeVoiceGreetingPending.mockReturnValue(true);

    renderAt("/searchpage");

    await waitFor(() => {
      expect(screen.getByTestId("voice-mode").textContent).toBe("auto");
    });
    expect(consumeVoiceGreetingPending).toHaveBeenCalledWith("alice");
    expect(consumeVoiceGreetingPending).toHaveBeenCalledTimes(1);
  });
});

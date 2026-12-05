import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import VoiceGreetingButton from "./VoiceGreetingButton";

const originalSynthesis = Object.getOwnPropertyDescriptor(window, "speechSynthesis");
const originalUtterance = Object.getOwnPropertyDescriptor(
  window,
  "SpeechSynthesisUtterance",
);

afterEach(() => {
  cleanup();
  if (originalSynthesis) {
    Object.defineProperty(window, "speechSynthesis", originalSynthesis);
  } else {
    delete window.speechSynthesis;
  }
  if (originalUtterance) {
    Object.defineProperty(window, "SpeechSynthesisUtterance", originalUtterance);
  } else {
    delete window.SpeechSynthesisUtterance;
  }
});

const configureSpeech = () => {
  const synthesis = {
    speak: jest.fn(),
    cancel: jest.fn(),
  };
  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    value: synthesis,
  });
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    configurable: true,
    value: jest.fn(function SpeechSynthesisUtterance(text) {
      this.text = text;
    }),
  });
  return synthesis;
};

test("speaks the personalized greeting only after the user activates it", async () => {
  const synthesis = configureSpeech();

  render(<VoiceGreetingButton name="Richard Colachagua" />);

  const button = await screen.findByRole("button", { name: "Hear greeting" });
  expect(synthesis.speak).not.toHaveBeenCalled();
  expect(
    screen.getByRole("group", { name: "Voice greeting for Richard" }),
  ).toBeTruthy();

  fireEvent.click(button);

  expect(synthesis.speak).toHaveBeenCalledTimes(1);
  expect(synthesis.speak.mock.calls[0][0].text).toBe(
    "Hello, Richard, what are we adding to your closet today?",
  );
  const utterance = synthesis.speak.mock.calls[0][0];
  expect(screen.getByRole("button", { name: "Stop greeting" })).toBeTruthy();
  expect(
    screen.queryByText(
      "Hello, Richard, what are we adding to your closet today?",
    ),
  ).toBeNull();

  act(() => utterance.onend());

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Hear greeting" })).toBeTruthy();
  });
  expect(screen.queryByRole("status")).toBeNull();
});

test("automatically greets after a fresh login when requested", async () => {
  const synthesis = configureSpeech();

  render(<VoiceGreetingButton name="Richard Colachagua" autoSpeak />);

  await waitFor(() => {
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
  });
  expect(synthesis.speak.mock.calls[0][0].text).toBe(
    "Hello, Richard, what are we adding to your closet today?",
  );
  expect(screen.queryByText("Welcome, Richard")).toBeNull();
  expect(
    screen.queryByText("Hello, Richard, what are we adding to your closet today?"),
  ).toBeNull();
});

test("offers manual playback when the browser blocks automatic speech", async () => {
  const synthesis = configureSpeech();

  render(<VoiceGreetingButton name="Richard" autoSpeak />);

  await waitFor(() => {
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
  });
  act(() => {
    synthesis.speak.mock.calls[0][0].onerror({ error: "not-allowed" });
  });

  expect(
    await screen.findByText(/blocked automatic speech/i),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Hear greeting" })).toBeTruthy();
});

test("asks for a first name instead of speaking a generic greeting", () => {
  const synthesis = configureSpeech();
  const onAddName = jest.fn();

  render(<VoiceGreetingButton onAddName={onAddName} />);

  expect(
    screen.getByText(/add your first and last name/i),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Hear greeting" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Add your name" }));
  expect(onAddName).toHaveBeenCalledTimes(1);
  expect(synthesis.speak).not.toHaveBeenCalled();
});

test("reports unsupported speech playback without rendering a dead control", async () => {
  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    value: undefined,
  });
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    configurable: true,
    value: undefined,
  });

  render(<VoiceGreetingButton name="Richard" />);

  const status = await screen.findByRole("status");
  expect(status.textContent).toMatch(/isn’t supported in this browser/i);
  expect(screen.queryByRole("button")).toBeNull();
});

test("surfaces browser playback failures", async () => {
  const synthesis = configureSpeech();
  synthesis.speak.mockImplementation(() => {
    throw new Error("blocked");
  });

  render(<VoiceGreetingButton name="Richard" />);
  fireEvent.click(await screen.findByRole("button", { name: "Hear greeting" }));

  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toMatch(
      /voice playback couldn’t start/i,
    );
  });
});

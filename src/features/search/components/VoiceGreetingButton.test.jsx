import {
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

  fireEvent.click(button);

  expect(synthesis.speak).toHaveBeenCalledTimes(1);
  expect(synthesis.speak.mock.calls[0][0].text).toBe(
    "Hello, Richard, what are we adding to your closet today?",
  );
  expect(screen.getByRole("button", { name: "Stop greeting" })).toBeTruthy();
});

test("asks for a first name instead of speaking a generic greeting", () => {
  const synthesis = configureSpeech();
  const onAddName = jest.fn();

  render(<VoiceGreetingButton onAddName={onAddName} />);

  expect(
    screen.getByText(/add your first name to your profile/i),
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
  expect(status.textContent).toMatch(/isn't supported in this browser/i);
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
      /playback couldn't start/i,
    );
  });
});

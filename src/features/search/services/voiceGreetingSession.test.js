import {
  consumeVoiceGreetingPending,
  markVoiceGreetingPending,
} from "./voiceGreetingSession";

beforeEach(() => {
  window.sessionStorage.clear();
});

test("consumes a pending greeting once for the matching account", () => {
  markVoiceGreetingPending("user-1");

  expect(consumeVoiceGreetingPending("user-1")).toBe(true);
  expect(consumeVoiceGreetingPending("user-1")).toBe(false);
});

test("clears a pending greeting when a different account arrives", () => {
  markVoiceGreetingPending("user-1");

  expect(consumeVoiceGreetingPending("user-2")).toBe(false);
  expect(consumeVoiceGreetingPending("user-1")).toBe(false);
});

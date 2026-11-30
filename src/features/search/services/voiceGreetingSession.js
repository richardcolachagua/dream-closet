const PENDING_GREETING_KEY = "dreamCloset.pendingVoiceGreeting";

export const markVoiceGreetingPending = (userId) => {
  if (!userId || typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(PENDING_GREETING_KEY, userId);
  } catch (error) {
    console.warn("Could not schedule the automatic voice greeting:", error);
  }
};

export const consumeVoiceGreetingPending = (userId) => {
  if (!userId || typeof window === "undefined") return false;

  try {
    const pendingUserId = window.sessionStorage.getItem(PENDING_GREETING_KEY);
    if (!pendingUserId) return false;
    window.sessionStorage.removeItem(PENDING_GREETING_KEY);
    return pendingUserId === userId;
  } catch (error) {
    console.warn("Could not read the automatic voice greeting state:", error);
    return false;
  }
};

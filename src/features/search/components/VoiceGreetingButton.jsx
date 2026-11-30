import { useCallback, useEffect, useRef, useState } from "react";
import { keyframes } from "@emotion/react";
import { Alert, Box, Button, IconButton, Stack, Typography } from "@mui/material";
import GraphicEqRoundedIcon from "@mui/icons-material/GraphicEqRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import { colors } from "../../../shared/ui/theme/designTokens";

const voiceWave = keyframes`
  0%, 100% { transform: scaleY(0.3); }
  50% { transform: scaleY(1); }
`;

export default function VoiceGreetingButton({
  name,
  onAddName,
  autoSpeak = false,
}) {
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const utteranceRef = useRef(null);
  const autoStartTimer = useRef(null);
  const autoAttempted = useRef(false);
  const greetingName = String(name || "").trim().split(/\s+/)[0] || "";
  const greeting = greetingName
    ? `Hello, ${greetingName}, what are we adding to your closet today?`
    : "";
  const supported =
    typeof window !== "undefined" &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof window.SpeechSynthesisUtterance === "function";

  useEffect(
    () => () => {
      if (utteranceRef.current && typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
      if (autoStartTimer.current && typeof window !== "undefined") {
        window.clearTimeout(autoStartTimer.current);
      }
      utteranceRef.current = null;
      autoStartTimer.current = null;
    },
    [],
  );

  const speakGreeting = useCallback(
    (automatic = false) => {
      if (!supported) return;

      setError("");
      setStatus("");
      if (speaking) {
        try {
          window.speechSynthesis.cancel();
          if (autoStartTimer.current) {
            window.clearTimeout(autoStartTimer.current);
            autoStartTimer.current = null;
          }
          utteranceRef.current = null;
          setSpeaking(false);
          setStatus("Greeting stopped.");
        } catch {
          setError("Voice playback couldn’t stop. Refresh the page to stop it.");
        }
        return;
      }

      try {
        const synthesis = window.speechSynthesis;
        synthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(greeting);
        const clearAutoStartTimer = () => {
          if (autoStartTimer.current) {
            window.clearTimeout(autoStartTimer.current);
            autoStartTimer.current = null;
          }
        };
        utterance.onstart = () => {
          clearAutoStartTimer();
          setStatus("Playing your greeting.");
        };
        utterance.onend = () => {
          clearAutoStartTimer();
          utteranceRef.current = null;
          setSpeaking(false);
          setStatus("Greeting finished.");
        };
        utterance.onerror = (event) => {
          clearAutoStartTimer();
          utteranceRef.current = null;
          setSpeaking(false);
          if (!["canceled", "interrupted"].includes(event.error)) {
            setError(
              automatic && event.error === "not-allowed"
                ? "Your browser blocked automatic speech. Select Hear greeting to play it."
                : "Voice playback failed. Check your device’s speech settings and try again.",
            );
          }
        };
        utteranceRef.current = utterance;
        synthesis.speak(utterance);
        if (automatic) {
          autoStartTimer.current = window.setTimeout(() => {
            if (utteranceRef.current !== utterance) return;
            try {
              synthesis.cancel();
            } catch {
              setError("Voice playback did not start. Refresh the page to stop it.");
            }
            utteranceRef.current = null;
            autoStartTimer.current = null;
            setSpeaking(false);
            setError(
              "Your browser didn’t start automatic speech. Select Hear greeting to play it.",
            );
          }, 6000);
        }
        setSpeaking(true);
        setStatus(automatic ? "Starting your greeting." : "Playing your greeting.");
      } catch {
        utteranceRef.current = null;
        setSpeaking(false);
        setError(
          automatic
            ? "Automatic voice couldn’t start. Select Hear greeting to try again."
            : "Voice playback couldn’t start. Check your device’s speech settings and try again.",
        );
      }
    },
    [greeting, speaking, supported],
  );

  useEffect(() => {
    if (
      !autoSpeak ||
      !supported ||
      !greetingName ||
      autoAttempted.current
    ) {
      return;
    }

    autoAttempted.current = true;
    speakGreeting(true);
  }, [autoSpeak, greetingName, speakGreeting, supported]);

  if (!greetingName) {
    return (
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        alignItems={{ xs: "flex-start", sm: "center" }}
      >
        <GraphicEqRoundedIcon aria-hidden="true" sx={{ color: colors.accent }} />
        <Typography variant="body2" color="text.secondary">
          Add your first and last name to personalize your welcome greeting.
        </Typography>
        <Button
          variant="text"
          size="small"
          onClick={onAddName}
          disabled={!onAddName}
          sx={{ color: colors.accent, fontWeight: 700 }}
        >
          Add your name
        </Button>
      </Stack>
    );
  }

  return (
    <Stack spacing={1}>
      <Stack
        direction="row"
        spacing={1.5}
        alignItems="center"
        aria-label="Personalized voice greeting"
      >
        <Box
          aria-hidden="true"
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "3px",
            width: 34,
            height: 32,
            color: colors.accent,
            flexShrink: 0,
          }}
        >
          {[0, 1, 2, 3, 4].map((index) => (
            <Box
              key={index}
              sx={{
                width: 3,
                height: [10, 18, 24, 16, 9][index],
                borderRadius: "999px",
                bgcolor: "currentColor",
                transform: "scaleY(0.35)",
                animation: speaking
                  ? `${voiceWave} ${620 + index * 75}ms ease-in-out infinite`
                  : "none",
                animationDelay: `${index * 70}ms`,
                "@media (prefers-reduced-motion: reduce)": {
                  animation: "none",
                },
              }}
            />
          ))}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, lineHeight: 1.35 }}>
            Welcome, {greetingName}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {greeting}
          </Typography>
        </Box>
        {supported ? (
          <IconButton
            onClick={() => speakGreeting(false)}
            aria-label={speaking ? "Stop greeting" : "Hear greeting"}
            aria-pressed={speaking}
            title={speaking ? "Stop greeting" : "Hear greeting"}
            sx={{
              color: colors.accent,
              "&.Mui-focusVisible": {
                outline: `3px solid ${colors.accent}`,
                outlineOffset: 2,
              },
            }}
          >
            {speaking ? <StopRoundedIcon /> : <VolumeUpRoundedIcon />}
          </IconButton>
        ) : (
          <Typography
            variant="caption"
            role="status"
            color="text.secondary"
            sx={{ maxWidth: 220 }}
          >
            Voice playback isn’t available in this browser. Your greeting is
            shown here; try a browser with speech support to hear it.
          </Typography>
        )}
      </Stack>
      {status && supported && (
        <Typography
          variant="caption"
          role="status"
          aria-live="polite"
          color="text.secondary"
          sx={{ pl: 5.5 }}
        >
          {status}
        </Typography>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

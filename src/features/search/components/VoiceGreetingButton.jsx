import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import StopIcon from "@mui/icons-material/Stop";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import { colors, radius } from "../../../shared/ui/theme/designTokens";

export default function VoiceGreetingButton({ name, onAddName }) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const utteranceRef = useRef(null);
  const greetingName = String(name || "").trim().split(/\s+/)[0] || "";
  const greeting = greetingName
    ? `Hello, ${greetingName}, what are we adding to your closet today?`
    : "";

  useEffect(() => {
    const available =
      typeof window !== "undefined" &&
      typeof window.speechSynthesis?.speak === "function" &&
      typeof window.SpeechSynthesisUtterance === "function";
    setSupported(available);

    return () => {
      if (utteranceRef.current && typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
      utteranceRef.current = null;
    };
  }, []);

  if (!greetingName) {
    return (
      <Box
        sx={{
          p: { xs: 2, sm: 2.5 },
          border: `1px solid ${colors.accentBorder}`,
          borderRadius: radius.md,
          bgcolor: colors.accentSoft,
        }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          alignItems={{ xs: "stretch", sm: "center" }}
          justifyContent="space-between"
        >
          <Box>
            <Typography
              variant="overline"
              sx={{ color: colors.accent, fontWeight: 800, lineHeight: 1.4 }}
            >
              Make it personal
            </Typography>
            <Typography variant="body2">
              Add your first name to your profile to hear a greeting by name.
            </Typography>
          </Box>
          <Button
            variant="outlined"
            size="small"
            onClick={onAddName}
            disabled={!onAddName}
            sx={{
              alignSelf: { xs: "stretch", sm: "center" },
              borderColor: colors.accentBorder,
              color: colors.textPrimary,
            }}
          >
            Add your name
          </Button>
        </Stack>
      </Box>
    );
  }

  const handleSpeak = () => {
    if (!supported) return;

    setError("");
    if (speaking) {
      try {
        window.speechSynthesis.cancel();
        utteranceRef.current = null;
        setSpeaking(false);
      } catch {
        setError("Voice playback couldn't stop. Try refreshing the page.");
      }
      return;
    }

    try {
      const synthesis = window.speechSynthesis;
      synthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(greeting);
      utterance.onend = () => {
        utteranceRef.current = null;
        setSpeaking(false);
      };
      utterance.onerror = (event) => {
        utteranceRef.current = null;
        setSpeaking(false);
        if (!["canceled", "interrupted"].includes(event.error)) {
          setError(
            "Voice playback failed. Check your device's speech settings and try again.",
          );
        }
      };
      utteranceRef.current = utterance;
      synthesis.speak(utterance);
      setSpeaking(true);
    } catch {
      utteranceRef.current = null;
      setSpeaking(false);
      setError("Voice playback couldn't start. Try again or check your device's speech settings.");
    }
  };

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 2.5 },
        border: `1px solid ${colors.accentBorder}`,
        borderRadius: radius.md,
        bgcolor: colors.accentSoft,
      }}
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        alignItems={{ xs: "stretch", sm: "center" }}
        justifyContent="space-between"
      >
        <Box>
          <Typography
            variant="overline"
            sx={{ color: colors.accent, fontWeight: 800, lineHeight: 1.4 }}
          >
            Welcome to your closet
          </Typography>
          <Typography variant="body1" sx={{ fontWeight: 600 }}>
            {greeting}
          </Typography>
        </Box>
        {supported ? (
          <Button
            variant="outlined"
            size="small"
            onClick={handleSpeak}
            startIcon={speaking ? <StopIcon /> : <VolumeUpIcon />}
            aria-label={speaking ? "Stop greeting" : "Hear greeting"}
            aria-pressed={speaking}
            sx={{
              alignSelf: { xs: "stretch", sm: "center" },
              borderColor: colors.accentBorder,
              color: colors.textPrimary,
              "&:hover": {
                borderColor: colors.accent,
                bgcolor: colors.surfaceSoftHover,
              },
            }}
          >
            {speaking ? "Stop greeting" : "Hear greeting"}
          </Button>
        ) : (
          <Typography variant="caption" role="status" color="text.secondary">
            Voice playback isn&apos;t supported in this browser.
          </Typography>
        )}
      </Stack>
      {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
    </Box>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../../backend/firebase/firebase";
import { ROUTES } from "../../../app/routes/routePaths";
import { useAuth } from "../../auth/AuthContext";
import OnboardingLayout from "../components/OnboardingLayout";
import { getNextOnboardingPath } from "../getNextOnboardingPath";
import { primaryButtonSx } from "../../../shared/ui/theme/componentStyles";
import { colors } from "../../../shared/ui/theme/designTokens";

const normalizeName = (value) => value.replace(/\s+/g, " ").trim();
const nameFieldSx = {
  "& .MuiInputLabel-root": { color: colors.textSecondary },
  "& .MuiInputLabel-root.Mui-focused": { color: colors.accent },
  "& .MuiInputBase-root": {
    color: colors.textPrimary,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: colors.border },
  "& .Mui-focused .MuiOutlinedInput-notchedOutline": {
    borderColor: colors.accent,
  },
};

export default function OnboardingProfilePage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const authNameParts = useMemo(
    () =>
      String(user?.displayName || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean),
    [user?.displayName],
  );
  const [firstName, setFirstName] = useState(
    profile?.firstName || authNameParts[0] || "",
  );
  const [lastName, setLastName] = useState(
    profile?.lastName || authNameParts.slice(1).join(" "),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile?.firstName || profile?.lastName) {
      setFirstName(profile.firstName || authNameParts[0] || "");
      setLastName(profile.lastName || authNameParts.slice(1).join(" "));
    }
  }, [authNameParts, profile?.firstName, profile?.lastName]);

  useEffect(() => {
    if (
      !saved ||
      !String(profile?.firstName || "").trim() ||
      !String(profile?.lastName || "").trim()
    ) {
      return;
    }

    navigate(
      profile.onboarding?.completed
        ? ROUTES.SEARCH
        : getNextOnboardingPath(profile.onboarding),
      { replace: true },
    );
  }, [navigate, profile, saved]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSaved(false);

    const normalizedFirstName = normalizeName(firstName);
    const normalizedLastName = normalizeName(lastName);
    if (!normalizedFirstName || !normalizedLastName) {
      setError("Enter both your first and last name to continue.");
      return;
    }
    if (normalizedFirstName.length > 60 || normalizedLastName.length > 60) {
      setError("Use 60 characters or fewer for each name.");
      return;
    }
    if (!user?.uid || user.isAnonymous) {
      setError("Sign in to save your name, then return to onboarding.");
      return;
    }

    setSaving(true);
    try {
      const updateUserProfile = httpsCallable(functions, "updateUserProfile");
      await updateUserProfile({
        firstName: normalizedFirstName,
        lastName: normalizedLastName,
      });
      setSaved(true);
    } catch (failure) {
      setError(
        failure?.message ||
          "We couldn’t save your name. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      currentStep={0}
      stepLabel="Step 1 of 4"
      title="What should we call you?"
      subtitle="Add your name so Dream Closet can personalize your account and greeting."
      helperText="Your first name is used in your welcome greeting. You can update both names later in your profile."
    >
      <Stack
        component="form"
        spacing={2.5}
        onSubmit={handleSubmit}
        noValidate
        sx={{ maxWidth: 560 }}
      >
        <Typography sx={{ color: "rgba(255,255,255,0.72)", lineHeight: 1.7 }}>
          Both fields are required. Your name is only used to personalize your
          experience.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {saved && (
          <Alert severity="success">
            Name saved. Your profile is syncing before we continue.
          </Alert>
        )}
        <TextField
          required
          fullWidth
          label="First name"
          autoComplete="given-name"
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
          disabled={saving || saved}
          sx={nameFieldSx}
        />
        <TextField
          required
          fullWidth
          label="Last name"
          autoComplete="family-name"
          value={lastName}
          onChange={(event) => setLastName(event.target.value)}
          disabled={saving || saved}
          sx={nameFieldSx}
        />
        <Stack direction="row" justifyContent="flex-end">
          <Button
            type="submit"
            variant="contained"
            disabled={saving || saved}
            sx={primaryButtonSx}
          >
            {saving ? "Saving..." : saved ? "Saved" : "Continue"}
          </Button>
        </Stack>
      </Stack>
    </OnboardingLayout>
  );
}

import React from "react";
import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import WestRoundedIcon from "@mui/icons-material/WestRounded";
import { colors } from "../../../shared/ui/theme/designTokens";
import {
  ghostButtonSx,
  primaryButtonSx,
} from "../../../shared/ui/theme/componentStyles";

const chipSx = (selected) => ({
  px: 1.2,
  py: 2.4,
  borderRadius: "999px",
  border: `1px solid ${selected ? colors.accentBorder : colors.border}`,
  backgroundColor: selected ? colors.accentSoft : colors.surface2,
  color: selected ? colors.accent : colors.textPrimary,
  fontWeight: selected ? 800 : 600,
  "&:hover": {
    backgroundColor: selected ? colors.accentSoft : colors.surface3,
  },
  "&.Mui-focusVisible": {
    outline: `3px solid ${colors.accent}`,
    outlineOffset: 2,
  },
  "&.Mui-disabled": {
    opacity: 0.55,
  },
});

const CategoryMultiSelectStep = ({
  categories = [],
  selectedCategories = [],
  onToggleCategory,
  onBack,
  onNext,
  loading = false,
  title = "What do you like to wear?",
  description = "Choose the clothing categories you care about most. We’ll use them to prioritize search results and early recommendations.",
  nextLabel = "Continue to brands",
  emptyMessage = "Choose a shopping preference first to unlock category recommendations.",
}) => {
  const hasCategories = categories.length > 0;
  const canContinue = selectedCategories.length > 0 && !loading;

  return (
    <Box>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        alignItems={{ xs: "flex-start", sm: "center" }}
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 1 }}
      >
        <Typography
          sx={{
            color: "white",
            fontWeight: 800,
            fontSize: { xs: "1.3rem", md: "1.55rem" },
          }}
        >
          {title}
        </Typography>

        <Box
          sx={{
            px: 1.4,
            py: 0.75,
            borderRadius: "999px",
            backgroundColor: "rgba(89,230,219,0.10)",
            border: "1px solid rgba(89,230,219,0.18)",
          }}
        >
          <Typography
            sx={{ color: colors.accent, fontWeight: 800, fontSize: "0.84rem" }}
          >
            {selectedCategories.length} selected
          </Typography>
        </Box>
      </Stack>

      <Typography
        sx={{
          color: "rgba(255,255,255,0.68)",
          fontSize: "0.98rem",
          lineHeight: 1.7,
          mb: 1.25,
        }}
      >
        {description}
      </Typography>

      <Typography
        sx={{
          color: "rgba(255,255,255,0.55)",
          fontSize: "0.88rem",
          mb: 3,
        }}
      >
        Pick as many as you want. You can change them later in Settings.
      </Typography>

      {hasCategories ? (
        <Stack
          direction="row"
          flexWrap="wrap"
          spacing={1}
          useFlexGap
          sx={{ mb: 4 }}
        >
          {categories.map((category) => {
            const selected = selectedCategories.includes(category);

            return (
              <Chip
                key={category}
                label={category}
                clickable
                disabled={loading}
                aria-pressed={selected}
                onClick={
                  loading ? undefined : () => onToggleCategory?.(category)
                }
                sx={chipSx(selected)}
              />
            );
          })}
        </Stack>
      ) : (
        <Box
          sx={{
            mb: 4,
            p: 2.25,
            borderRadius: "18px",
            border: "1px solid rgba(255,255,255,0.08)",
            backgroundColor: "rgba(255,255,255,0.04)",
          }}
        >
          <Typography
            sx={{
              textAlign: "center",
              color: "rgba(255,255,255,0.68)",
            }}
          >
            {emptyMessage}
          </Typography>
        </Box>
      )}

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        alignItems={{ xs: "stretch", sm: "center" }}
        justifyContent="space-between"
      >
        {onBack ? (
          <Button
            variant="text"
            onClick={onBack}
            disabled={loading}
            startIcon={<WestRoundedIcon />}
            sx={{
              ...ghostButtonSx,
              minHeight: 50,
              px: 3,
              borderRadius: "999px",
              width: { xs: "100%", sm: "auto" },
              color: "rgba(255,255,255,0.74)",
            }}
          >
            Back
          </Button>
        ) : null}

        {onNext ? (
          <Button
            variant="contained"
            onClick={onNext}
            disabled={!canContinue}
            endIcon={<ArrowForwardRoundedIcon />}
            sx={{
              ...primaryButtonSx,
              minHeight: 50,
              px: 3.25,
              borderRadius: "999px",
              width: { xs: "100%", sm: "auto" },
            }}
          >
            {loading ? "Saving..." : nextLabel}
          </Button>
        ) : null}
      </Stack>
    </Box>
  );
};

export default CategoryMultiSelectStep;

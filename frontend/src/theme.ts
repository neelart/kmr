// Kamoraa theme tokens
export const palette = {
  primary: "#5B1025",
  primaryLight: "#8A1E3C",
  primaryDark: "#310612",
  gold: "#D4AF37",
  goldSubtle: "#F6EBCE",
  cream: "#FDFBF7",
  creamSurface: "#F5EFE9",
  creamBorder: "#E8DDD7",
  inkPrimary: "#1C1618",
  inkSecondary: "#5C5255",
  nightBg: "#120B0D",
  nightSurface: "#1A1013",
  nightSurfaceElevated: "#26171B",
  nightText: "#FDFBF7",
  nightTextMuted: "#A99B9F",
  nightBorder: "#3A282D",
  error: "#C0392B",
  success: "#4E7A58",
};

export type ThemeMode = "light" | "dark";

export const makeTheme = (mode: ThemeMode) => {
  const dark = mode === "dark";
  return {
    mode,
    colors: {
      bg: dark ? palette.nightBg : palette.cream,
      surface: dark ? palette.nightSurface : "#FFFFFF",
      surfaceElevated: dark ? palette.nightSurfaceElevated : palette.creamSurface,
      text: dark ? palette.nightText : palette.inkPrimary,
      textMuted: dark ? palette.nightTextMuted : palette.inkSecondary,
      border: dark ? palette.nightBorder : palette.creamBorder,
      primary: palette.primary,
      primaryLight: palette.primaryLight,
      gold: palette.gold,
      goldSubtle: palette.goldSubtle,
      error: palette.error,
      success: palette.success,
    },
    radius: { sm: 8, md: 12, lg: 16, xl: 24, pill: 9999 },
    space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
    fontDisplay: "Georgia", // elegant serif substitute (system available)
    fontBody: "System",
  };
};

export type KTheme = ReturnType<typeof makeTheme>;

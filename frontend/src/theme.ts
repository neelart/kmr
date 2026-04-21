// Kamoraa theme palettes — 4 themes with admin default
export type ThemeKey = "light_premium" | "dark_elegant" | "romantic" | "minimal";

type Palette = {
  bg: string; surface: string; surfaceElevated: string;
  text: string; textMuted: string; border: string;
  primary: string; primaryLight: string;
  gold: string; goldSubtle: string;
  error: string; success: string;
};

const PALETTES: Record<ThemeKey, Palette & { isDark: boolean }> = {
  light_premium: {
    isDark: false,
    bg: "#FDFBF7", surface: "#FFFFFF", surfaceElevated: "#F5EFE9",
    text: "#1C1618", textMuted: "#5C5255", border: "#E8DDD7",
    primary: "#5B1025", primaryLight: "#8A1E3C",
    gold: "#D4AF37", goldSubtle: "#F6EBCE",
    error: "#C0392B", success: "#4E7A58",
  },
  dark_elegant: {
    isDark: true,
    bg: "#120B0D", surface: "#1A1013", surfaceElevated: "#26171B",
    text: "#FDFBF7", textMuted: "#A99B9F", border: "#3A282D",
    primary: "#8A1E3C", primaryLight: "#B43361",
    gold: "#E5C26C", goldSubtle: "#3A2E18",
    error: "#E5786C", success: "#8EBA9A",
  },
  romantic: {
    isDark: false,
    bg: "#FFF5F5", surface: "#FFFFFF", surfaceElevated: "#FFE4E6",
    text: "#2E1216", textMuted: "#7B4B55", border: "#F7CFD5",
    primary: "#C04E73", primaryLight: "#E27A9C",
    gold: "#E1A87B", goldSubtle: "#FFE0D0",
    error: "#C0392B", success: "#7F9F85",
  },
  minimal: {
    isDark: false,
    bg: "#FAFAFA", surface: "#FFFFFF", surfaceElevated: "#F2F2F2",
    text: "#111111", textMuted: "#6B6B6B", border: "#E4E4E4",
    primary: "#111111", primaryLight: "#333333",
    gold: "#8A7B4E", goldSubtle: "#EFE8D1",
    error: "#B74F43", success: "#4B7D5D",
  },
};

export const makeTheme = (key: ThemeKey) => {
  const p = PALETTES[key] || PALETTES.light_premium;
  return {
    mode: (p.isDark ? "dark" : "light") as "light" | "dark",
    themeKey: key,
    colors: {
      bg: p.bg, surface: p.surface, surfaceElevated: p.surfaceElevated,
      text: p.text, textMuted: p.textMuted, border: p.border,
      primary: p.primary, primaryLight: p.primaryLight,
      gold: p.gold, goldSubtle: p.goldSubtle,
      error: p.error, success: p.success,
    },
    radius: { sm: 8, md: 12, lg: 16, xl: 24, pill: 9999 },
    space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
    fontDisplay: "Georgia",
    fontBody: "System",
  };
};

// Legacy palette object used in splash
export const palette = PALETTES.light_premium;

export type KTheme = ReturnType<typeof makeTheme>;

// Theme metadata exposed to UI
export const THEME_LABELS: Record<ThemeKey, { name: string; description: string }> = {
  light_premium: { name: "Light Premium", description: "Warm cream with burgundy + gold" },
  dark_elegant: { name: "Dark Elegant", description: "Deep night with champagne" },
  romantic: { name: "Romantic", description: "Soft blush with rose" },
  minimal: { name: "Minimal Modern", description: "Crisp neutrals" },
};

// Kamoraa — premium relationship palette (warm cream + Pink→Purple→Orange gradient)
// Theme keys preserved for backward compatibility.
export type ThemeKey = "light_premium" | "dark_elegant" | "romantic" | "minimal";

type Palette = {
  bg: string; bgAlt: string;                 // page + variant background
  surface: string; surfaceElevated: string;  // card + raised card
  glass: string;                             // translucent overlay
  text: string; textMuted: string; border: string;
  primary: string; primaryLight: string;     // hero / CTA
  gold: string; goldSubtle: string;          // accent
  coral: string; lavender: string; peach: string; violet: string;  // playful accents
  gradientPrimary: string[];                 // hero gradient (Pink → Purple → Orange)
  gradientSoft: string[];                    // background wash
  error: string; success: string;
};

const PALETTES: Record<ThemeKey, Palette & { isDark: boolean }> = {
  light_premium: {
    isDark: false,
    // Soft cream backgrounds
    bg: "#FFFDFC", bgAlt: "#FFF7F8",
    surface: "#FFFFFF", surfaceElevated: "#FFF8F3",
    glass: "rgba(255,255,255,0.72)",
    text: "#1F1520", textMuted: "#7A6A75", border: "#F1E4EA",
    // Primary = warm pink→violet, matches gradient
    primary: "#E24B8F", primaryLight: "#F27BAA",
    gold: "#F5B36A", goldSubtle: "#FFEEDA",
    coral: "#FF7A70", lavender: "#B79CFF", peach: "#FFB199", violet: "#8B5CF6",
    gradientPrimary: ["#FF7EB3", "#8B5CF6", "#FFA46B"],
    gradientSoft: ["#FFF3F0", "#FFF7F8", "#FEF3FF"],
    error: "#D9534F", success: "#4E9B7A",
  },
  dark_elegant: {
    isDark: true,
    bg: "#120B12", bgAlt: "#1A1119",
    surface: "#1E1420", surfaceElevated: "#2A1D2E",
    glass: "rgba(30,20,32,0.72)",
    text: "#FFF7FB", textMuted: "#B49BAA", border: "#3A2A38",
    primary: "#E667A0", primaryLight: "#F489BB",
    gold: "#F5B36A", goldSubtle: "#3A2E18",
    coral: "#FF9891", lavender: "#C6B0FF", peach: "#FFC4AE", violet: "#A78BFA",
    gradientPrimary: ["#F489BB", "#A78BFA", "#FFB477"],
    gradientSoft: ["#1A1119", "#1E1420", "#22162A"],
    error: "#E5786C", success: "#7EC4A6",
  },
  romantic: {
    isDark: false,
    bg: "#FFF7F8", bgAlt: "#FFF0F3",
    surface: "#FFFFFF", surfaceElevated: "#FFE7EE",
    glass: "rgba(255,255,255,0.75)",
    text: "#3A1524", textMuted: "#8A5666", border: "#FFCDD8",
    primary: "#E24B8F", primaryLight: "#F27BAA",
    gold: "#F1A87B", goldSubtle: "#FFE0D0",
    coral: "#FF7A70", lavender: "#C7B4FF", peach: "#FFB199", violet: "#A45BFF",
    gradientPrimary: ["#FF6FA0", "#A45BFF", "#FFA46B"],
    gradientSoft: ["#FFF0F3", "#FFF7F8", "#FDEAFF"],
    error: "#C0392B", success: "#7F9F85",
  },
  minimal: {
    isDark: false,
    bg: "#FFFDFC", bgAlt: "#FAFAFA",
    surface: "#FFFFFF", surfaceElevated: "#F5F5F5",
    glass: "rgba(255,255,255,0.8)",
    text: "#111111", textMuted: "#6B6B6B", border: "#E8E8E8",
    primary: "#111111", primaryLight: "#333333",
    gold: "#8A7B4E", goldSubtle: "#EFE8D1",
    coral: "#FF7A70", lavender: "#B79CFF", peach: "#FFB199", violet: "#8B5CF6",
    gradientPrimary: ["#111111", "#4C4C4C", "#8A7B4E"],
    gradientSoft: ["#F5F5F5", "#FAFAFA", "#EFEFEF"],
    error: "#B74F43", success: "#4B7D5D",
  },
};

export const makeTheme = (key: ThemeKey) => {
  const p = PALETTES[key] || PALETTES.light_premium;
  return {
    mode: (p.isDark ? "dark" : "light") as "light" | "dark",
    themeKey: key,
    colors: {
      bg: p.bg, bgAlt: p.bgAlt,
      surface: p.surface, surfaceElevated: p.surfaceElevated,
      glass: p.glass,
      text: p.text, textMuted: p.textMuted, border: p.border,
      primary: p.primary, primaryLight: p.primaryLight,
      gold: p.gold, goldSubtle: p.goldSubtle,
      coral: p.coral, lavender: p.lavender, peach: p.peach, violet: p.violet,
      error: p.error, success: p.success,
    },
    gradients: {
      primary: p.gradientPrimary,
      soft: p.gradientSoft,
    },
    radius: { sm: 10, md: 14, lg: 20, xl: 28, pill: 9999 },
    space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
    shadow: {
      // React Native web maps boxShadow directly; native uses shadow*
      soft: {
        shadowColor: p.isDark ? "#000" : "#C97A9C",
        shadowOpacity: p.isDark ? 0.4 : 0.10,
        shadowOffset: { width: 0, height: 6 },
        shadowRadius: 16,
        elevation: 4,
      },
      lifted: {
        shadowColor: p.isDark ? "#000" : "#A053C6",
        shadowOpacity: p.isDark ? 0.5 : 0.15,
        shadowOffset: { width: 0, height: 12 },
        shadowRadius: 24,
        elevation: 10,
      },
    },
    fontDisplay: "Georgia",
    fontBody: "System",
    isDark: p.isDark,
  };
};

// Legacy palette object used in splash
export const palette = PALETTES.light_premium;

export type KTheme = ReturnType<typeof makeTheme>;

export const THEME_LABELS: Record<ThemeKey, { name: string; description: string }> = {
  light_premium: { name: "Warm Premium", description: "Cream + pink→violet gradient" },
  dark_elegant: { name: "Dark Elegant", description: "Deep night with soft blush" },
  romantic: { name: "Romantic", description: "Soft blush with rose" },
  minimal: { name: "Minimal Modern", description: "Crisp neutrals" },
};

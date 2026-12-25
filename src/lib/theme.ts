export const THEME_STORAGE_KEY = "repolens-theme";

export const THEME_COLORS = {
  dark: "#070b12",
  light: "#f6f8fc",
} as const;

export type Theme = keyof typeof THEME_COLORS;

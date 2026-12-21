export const THEME_STORAGE_KEY = "repolens-theme";

export const THEME_COLORS = {
  dark: "#070b12",
  light: "#f6f8fc",
} as const;

export type Theme = keyof typeof THEME_COLORS;

/**
 * Runs in the document head before first paint so a saved light preference
 * never flashes dark (and dark stays the default when nothing is saved).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");var d=t!=="light";document.documentElement.classList.toggle("dark",d);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"${THEME_COLORS.dark}":"${THEME_COLORS.light}")}catch(e){document.documentElement.classList.add("dark")}})();`;

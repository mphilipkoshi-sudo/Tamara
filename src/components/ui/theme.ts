/** Theme preference handling. Shared by the root layout (init script) and ThemeToggle. */

export type ThemePreference = "light" | "dark" | "system";
export const THEME_STORAGE_KEY = "tamra-theme";

/**
 * Inline script for <head>. A static string (no user input), so it is safe to inline.
 * "system" (or nothing stored) leaves data-theme unset and the CSS media query decides.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t);}}catch(e){}})();`;

export function applyTheme(pref: ThemePreference): void {
  const root = document.documentElement;
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
  try {
    if (pref === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
}

export function readThemePreference(): ThemePreference {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t === "light" || t === "dark") return t;
  } catch {
    /* ignore */
  }
  return "system";
}

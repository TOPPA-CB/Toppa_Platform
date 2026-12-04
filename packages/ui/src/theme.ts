/**
 * Light and dark mode. With no saved choice, pages follow the device (pure CSS, see
 * tokens.css). A saved choice lives in the `toppa-theme` cookie, shared across every
 * *.toppa.com.au app, and is applied before the first paint by THEME_SCRIPT, which each app
 * serves from /theme.js (a same-origin file, so it passes the Content Security Policy).
 */
export type ThemeChoice = "device" | "light" | "dark";

export const THEME_COOKIE = "toppa-theme";

/** Shared parent domain, so a choice made in Toppa Live also applies in the Hub and the Site. */
const SHARED_DOMAIN = "toppa.com.au";

/** Runs in <head> before the page paints. Kept tiny and dependency-free. */
export const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/);if(m)document.documentElement.dataset.theme=m[1];}catch(e){}})();\n`;

/** The Set-Cookie string for a choice. "device" clears the cookie. */
export function themeCookie(choice: ThemeChoice, hostname: string): string {
  const onShared = hostname === SHARED_DOMAIN || hostname.endsWith(`.${SHARED_DOMAIN}`);
  const parts = [
    `${THEME_COOKIE}=${choice === "device" ? "" : choice}`,
    "Path=/",
    `Max-Age=${choice === "device" ? 0 : 60 * 60 * 24 * 400}`,
    "SameSite=Lax",
  ];
  if (onShared) parts.push(`Domain=${SHARED_DOMAIN}`, "Secure");
  return parts.join("; ");
}

/** The choice currently applied to the page (what THEME_SCRIPT or the toggle set). */
export function readThemeChoice(root: { dataset: DOMStringMap }): ThemeChoice {
  const value = root.dataset.theme;
  return value === "light" || value === "dark" ? value : "device";
}

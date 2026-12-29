import { COLOR_MODE_STORAGE_KEY, reapplyActiveTheme } from "./themes";

export type ColorMode = "light" | "dark" | "system";
export type ResolvedColorMode = "light" | "dark";

export const COLOR_MODE_EVENT = "wm-color-mode-change";
export { COLOR_MODE_STORAGE_KEY };

const NON_APP_EXACT = new Set(["/login", "/essai", "/accueil", "/informations-legales"]);

export function isNonAppPath(pathname: string): boolean {
  return pathname.startsWith("/admin") || NON_APP_EXACT.has(pathname);
}

export function getStoredColorMode(): ColorMode {
  if (typeof window === "undefined") return "system";
  try {
    const raw = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    // Stockage indisponible (navigation privée).
  }
  return "system";
}

export function getSystemColorMode(): ResolvedColorMode {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveColorMode(mode: ColorMode): ResolvedColorMode {
  return mode === "system" ? getSystemColorMode() : mode;
}

function updateMetaColorScheme(content: "light" | "dark" | "light dark") {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", content);
  }
}

export function applyColorMode(
  mode: ColorMode,
  opts?: { persist?: boolean; notify?: boolean }
): ResolvedColorMode {
  if (opts?.persist) {
    try {
      if (mode === "system") {
        localStorage.removeItem(COLOR_MODE_STORAGE_KEY);
      } else {
        localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
      }
    } catch {
      // Stockage indisponible : le mode reste appliqué pour la session.
    }
  }

  const resolved = resolveColorMode(mode);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  updateMetaColorScheme(mode === "system" ? "light dark" : mode);
  reapplyActiveTheme();

  if (opts?.notify !== false) {
    window.dispatchEvent(new CustomEvent(COLOR_MODE_EVENT, { detail: { mode, resolved } }));
  }

  return resolved;
}

/** Force le mode clair (pages publiques, authentification et back-office plateforme). */
export function resetColorMode() {
  document.documentElement.classList.remove("dark");
  updateMetaColorScheme("light");
}

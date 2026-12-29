/**
 * Couleurs d'application au choix de l'administrateur (réglage par organisation).
 * Source unique : la pastille du réglage, le script anti-flash du layout racine et applyTheme()
 * lisent tous ce tableau. Chaque couleur dispose de sa variante claire et de sa variante sombre
 * pour garder un contraste >= 4.5:1 dans les deux modes.
 */
export const THEMES = [
  {
    key: "noir",
    label: "Noir",
    primary: "#171717",
    primaryFg: "#FFFFFF",
    soft: "#EDEDED",
    darkPrimary: "#F4F5F7",
    darkPrimaryFg: "#111113",
    darkSoft: "#23262F",
  },
  {
    key: "bleu",
    label: "Bleu",
    primary: "#1D4ED8",
    primaryFg: "#FFFFFF",
    soft: "#E8EEFC",
    darkPrimary: "#2563EB",
    darkPrimaryFg: "#FFFFFF",
    darkSoft: "#172554",
  },
  {
    key: "rouge",
    label: "Rouge",
    primary: "#B91C1C",
    primaryFg: "#FFFFFF",
    soft: "#FBEAEA",
    darkPrimary: "#DC2626",
    darkPrimaryFg: "#FFFFFF",
    darkSoft: "#3B1519",
  },
  {
    key: "orange",
    label: "Orange",
    primary: "#C2410C",
    primaryFg: "#FFFFFF",
    soft: "#FDEEE6",
    darkPrimary: "#F97316",
    darkPrimaryFg: "#111113",
    darkSoft: "#3B1D0E",
  },
  {
    key: "vert",
    label: "Vert",
    primary: "#15803D",
    primaryFg: "#FFFFFF",
    soft: "#E7F4EC",
    darkPrimary: "#22C55E",
    darkPrimaryFg: "#0B1210",
    darkSoft: "#122E21",
  },
  {
    key: "prune",
    label: "Prune",
    primary: "#5D0E41",
    primaryFg: "#FFFFFF",
    soft: "#F4E9EF",
    darkPrimary: "#A22575",
    darkPrimaryFg: "#FFFFFF",
    darkSoft: "#321327",
  },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];
export const THEME_KEYS = THEMES.map((t) => t.key) as [ThemeKey, ...ThemeKey[]];
export const DEFAULT_THEME: ThemeKey = "noir";
export const THEME_STORAGE_KEY = "wm-theme";
export const COLOR_MODE_STORAGE_KEY = "wm-color-scheme";

let activeThemeKey: ThemeKey | null = null;

function findTheme(key: string | null | undefined) {
  return THEMES.find((t) => t.key === key) ?? THEMES[0];
}

function setThemeVariables(theme: (typeof THEMES)[number]) {
  const isDark = document.documentElement.classList.contains("dark");
  const style = document.documentElement.style;
  style.setProperty("--primary", isDark ? theme.darkPrimary : theme.primary);
  style.setProperty("--primary-foreground", isDark ? theme.darkPrimaryFg : theme.primaryFg);
  style.setProperty("--ring", isDark ? theme.darkPrimary : theme.primary);
  style.setProperty("--primary-soft", isDark ? theme.darkSoft : theme.soft);
}

/** Applique la couleur sur <html> et la mémorise pour le prochain chargement (anti-flash). */
export function applyTheme(key: string | null | undefined) {
  const theme = findTheme(key);
  activeThemeKey = theme.key;
  setThemeVariables(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.key);
  } catch {
    // Stockage indisponible (navigation privée) : la couleur reste appliquée pour la session.
  }
}

/** Réapplique la couleur active (après bascule clair/sombre) sans écraser localStorage. */
export function reapplyActiveTheme() {
  let key: string | null = activeThemeKey;
  if (!key) {
    try {
      key = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      key = DEFAULT_THEME;
    }
  }
  setThemeVariables(findTheme(key));
}

/** Retire la couleur (back-office plateforme et pages publiques / auth). */
export function resetTheme() {
  activeThemeKey = null;
  const style = document.documentElement.style;
  ["--primary", "--primary-foreground", "--ring", "--primary-soft"].forEach((v) => style.removeProperty(v));
}

const BOOTSTRAP_THEME_MAP = Object.fromEntries(
  THEMES.map((t) => [t.key, [t.primary, t.primaryFg, t.soft, t.darkPrimary, t.darkPrimaryFg, t.darkSoft]])
);

/** Script inline exécuté avant le premier affichage : remet le mode clair/sombre et la dernière couleur connue. */
export const THEME_BOOTSTRAP = `(function(){try{var p=location.pathname;if(p.indexOf('/admin')===0||p==='/login'||p==='/essai'||p==='/accueil'||p==='/informations-legales')return;var m=localStorage.getItem(${JSON.stringify(COLOR_MODE_STORAGE_KEY)});var dark=m==='dark'||(m!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);var root=document.documentElement;root.classList.toggle('dark',dark);var meta=document.querySelector('meta[name="color-scheme"]');if(meta)meta.setAttribute('content',m==='dark'?'dark':m==='light'?'light':'light dark');var k=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})||'noir';var t=${JSON.stringify(BOOTSTRAP_THEME_MAP)}[k];if(!t)return;var s=root.style;s.setProperty('--primary',dark?t[3]:t[0]);s.setProperty('--primary-foreground',dark?t[4]:t[1]);s.setProperty('--ring',dark?t[3]:t[0]);s.setProperty('--primary-soft',dark?t[5]:t[2]);}catch(e){}})();`;

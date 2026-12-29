"use client";

import { useEffect } from "react";
import { useSession } from "@/lib/hooks/useSession";
import { applyTheme, resetTheme } from "@/lib/config/themes";
import {
  applyColorMode,
  COLOR_MODE_STORAGE_KEY,
  getStoredColorMode,
  resetColorMode,
} from "@/lib/config/colorMode";

/** Synchronise le mode clair/sombre (local + OS + multi-onglets) et la couleur de l'organisation. */
export function ThemeSync() {
  const { organization } = useSession();
  const themeColor = organization?.themeColor;

  useEffect(() => {
    applyColorMode(getStoredColorMode(), { persist: false, notify: false });

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (getStoredColorMode() === "system") {
        applyColorMode("system", { persist: false });
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === COLOR_MODE_STORAGE_KEY || event.key === null) {
        applyColorMode(getStoredColorMode(), { persist: false });
      }
    };

    mq.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      mq.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (themeColor) applyTheme(themeColor);
  }, [themeColor]);

  return null;
}

/** Back-office plateforme et pages d'authentification : toujours en mode clair et couleur par défaut. */
export function ThemeReset() {
  useEffect(() => {
    resetColorMode();
    resetTheme();
  }, []);
  return null;
}

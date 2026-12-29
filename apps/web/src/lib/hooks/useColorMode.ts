"use client";

import { useCallback, useEffect, useState } from "react";
import {
  applyColorMode,
  COLOR_MODE_EVENT,
  COLOR_MODE_STORAGE_KEY,
  getStoredColorMode,
  getSystemColorMode,
  resolveColorMode,
  type ColorMode,
  type ResolvedColorMode,
} from "@/lib/config/colorMode";

export function useColorMode() {
  const [mode, setModeState] = useState<ColorMode>("system");
  const [resolved, setResolved] = useState<ResolvedColorMode>("light");
  const [systemMode, setSystemMode] = useState<ResolvedColorMode>("light");

  useEffect(() => {
    const syncFromEnv = () => {
      const stored = getStoredColorMode();
      const sys = getSystemColorMode();
      setModeState(stored);
      setSystemMode(sys);
      setResolved(resolveColorMode(stored));
    };

    syncFromEnv();

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ mode: ColorMode; resolved: ResolvedColorMode }>).detail;
      if (detail) {
        setModeState(detail.mode);
        setResolved(detail.resolved);
        setSystemMode(getSystemColorMode());
      } else {
        syncFromEnv();
      }
    };

    const onSystemChange = () => {
      setSystemMode(getSystemColorMode());
      setResolved(resolveColorMode(getStoredColorMode()));
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === COLOR_MODE_STORAGE_KEY || event.key === null) {
        syncFromEnv();
      }
    };

    window.addEventListener(COLOR_MODE_EVENT, onCustomEvent);
    window.addEventListener("storage", onStorage);
    mq.addEventListener("change", onSystemChange);

    return () => {
      window.removeEventListener(COLOR_MODE_EVENT, onCustomEvent);
      window.removeEventListener("storage", onStorage);
      mq.removeEventListener("change", onSystemChange);
    };
  }, []);

  const setMode = useCallback((next: ColorMode) => {
    const nextResolved = applyColorMode(next, { persist: true, notify: true });
    setModeState(next);
    setResolved(nextResolved);
  }, []);

  return { mode, resolved, systemMode, setMode };
}

"use client";

import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useColorMode } from "@/lib/hooks/useColorMode";
import type { ColorMode } from "@/lib/config/colorMode";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ColorMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "light", label: "Clair", icon: Sun },
  { value: "dark", label: "Sombre", icon: Moon },
  { value: "system", label: "Système", icon: Monitor },
];

interface ColorModeSwitchProps {
  variant?: "compact" | "full";
  className?: string;
}

export function ColorModeSwitch({ variant = "compact", className }: ColorModeSwitchProps) {
  const { mode, systemMode, setMode } = useColorMode();
  const isFull = variant === "full";

  return (
    <div className={cn(isFull ? "space-y-2.5" : undefined, className)}>
      <div
        role="radiogroup"
        aria-label="Mode d'affichage"
        className={cn(
          "grid grid-cols-3 gap-1 rounded-xl bg-muted p-1 border border-border",
          isFull ? "max-w-md" : "w-full"
        )}
      >
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = mode === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMode(value)}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isFull ? "h-10 px-3 text-sm" : "h-8 px-2 text-xs",
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className={cn(isFull ? "w-4 h-4" : "w-3.5 h-3.5", "flex-shrink-0")} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {isFull && mode === "system" && (
        <p className="text-xs text-muted-foreground">
          Suit automatiquement l&apos;appareil (actuellement {systemMode === "dark" ? "sombre" : "clair"}).
        </p>
      )}
    </div>
  );
}

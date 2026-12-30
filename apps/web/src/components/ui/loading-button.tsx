"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  icon?: React.ReactNode;
}

/**
 * Bouton d'action asynchrone standard : affiche une icône animée (spinner),
 * marque `aria-busy`, et empêche les doubles clics pendant l'attente.
 */
export function LoadingButton({
  loading = false,
  loadingText,
  icon,
  disabled,
  className,
  children,
  ...props
}: LoadingButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center gap-2 active:scale-[0.98] motion-reduce:active:scale-100 transition-all disabled:opacity-60 disabled:pointer-events-none",
        className
      )}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" aria-hidden="true" />
      ) : (
        icon
      )}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}

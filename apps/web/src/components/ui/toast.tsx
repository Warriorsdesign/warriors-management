"use client";

import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { useUIStore } from "@/lib/store/useUIStore";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Toast() {
  const { toastMessage, toastType, hideToast } = useUIStore();

  useEffect(() => {
    if (!toastMessage) return;
    const duration = toastType === "error" ? 5000 : 3000;
    const timer = setTimeout(() => {
      hideToast();
    }, duration);
    return () => clearTimeout(timer);
  }, [toastMessage, toastType, hideToast]);

  if (!toastMessage || typeof document === "undefined") return null;

  return createPortal(
    <div
      role={toastType === "error" ? "alert" : "status"}
      className={cn(
        "fixed bottom-6 right-6 md:bottom-10 md:right-10 max-w-md px-4 py-3 rounded-lg shadow-xl flex items-start gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300 z-[140] border",
        toastType === "success"
          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/95 dark:text-emerald-200 dark:border-emerald-800"
          : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/95 dark:text-rose-200 dark:border-rose-800"
      )}
    >
      {toastType === "success" ? (
        <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
      ) : (
        <AlertCircle className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" />
      )}
      <p className="text-sm font-medium leading-snug">{toastMessage}</p>
      <button
        type="button"
        onClick={hideToast}
        aria-label="Fermer la notification"
        className="p-0.5 -mr-1 rounded opacity-70 hover:opacity-100 transition-opacity flex-shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>,
    document.body
  );
}

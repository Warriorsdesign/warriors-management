"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calendar, Layers, RotateCcw, X } from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";

export type PeriodType = "today" | "this_month" | "last_month" | "quarter" | "year" | "custom";

const PERIOD_TABS: { value: PeriodType; label: string }[] = [
  { value: "today", label: "Aujourd'hui" },
  { value: "this_month", label: "Ce mois" },
  { value: "last_month", label: "Mois précédent" },
  { value: "quarter", label: "Trimestre" },
  { value: "year", label: "Année" },
  { value: "custom", label: "Personnalisé" },
];

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface DashboardFilterBarProps {
  periodType: PeriodType;
  onPeriodChange: (period: PeriodType) => void;
  customFrom: Date | undefined;
  customTo: Date | undefined;
  onCustomFromChange: (date: Date | undefined) => void;
  onCustomToChange: (date: Date | undefined) => void;
  formationOptions: { label: string; value: string }[];
  selectedFormationIds: string[];
  onFormationsChange: (ids: string[]) => void;
  onReset: () => void;
}

export function DashboardFilterBar({
  periodType,
  onPeriodChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  formationOptions,
  selectedFormationIds,
  onFormationsChange,
  onReset,
}: DashboardFilterBarProps) {
  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean; animate: boolean }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false,
  });

  const periodContainerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Partial<Record<PeriodType, HTMLButtonElement | null>>>({});

  const updateIndicator = useCallback(() => {
    const activeButton = buttonRefs.current[periodType];
    if (!activeButton) return;
    setIndicator((prev) => ({
      left: activeButton.offsetLeft,
      width: activeButton.offsetWidth,
      ready: true,
      animate: prev.ready,
    }));
  }, [periodType]);

  useIsomorphicLayoutEffect(() => {
    updateIndicator();
  }, [updateIndicator]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => updateIndicator());
    observer.observe(track);
    return () => observer.disconnect();
  }, [updateIndicator]);

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    el.inert = !customPopoverOpen;
  }, [customPopoverOpen]);

  useEffect(() => {
    if (!customPopoverOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-datepicker-popup="true"]')) {
        return;
      }
      if (!periodContainerRef.current?.contains(target as Node)) {
        setCustomPopoverOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setCustomPopoverOpen(false);
        buttonRefs.current.custom?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [customPopoverOpen]);

  const handleTabClick = (value: PeriodType) => {
    if (value === "custom") {
      if (periodType === "custom") {
        setCustomPopoverOpen((open) => !open);
      } else {
        onPeriodChange("custom");
        setCustomPopoverOpen(true);
      }
      return;
    }
    onPeriodChange(value);
    setCustomPopoverOpen(false);
  };

  const hasActiveFilters =
    periodType !== "today" ||
    selectedFormationIds.length > 0 ||
    Boolean(customFrom) ||
    Boolean(customTo);

  const handleResetClick = () => {
    setCustomPopoverOpen(false);
    onReset();
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5">
      <div ref={periodContainerRef} className="relative max-w-full">
        <div className="inline-flex items-center h-10 p-1 bg-card border border-border rounded-xl shadow-sm">
          <div ref={trackRef} role="group" aria-label="Période" className="relative isolate flex items-center gap-0.5 h-full">
            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${indicator.left}px)`,
                width: `${indicator.width}px`,
              }}
              className={cn(
                "pointer-events-none absolute top-0 bottom-0 left-0 rounded-lg bg-primary-soft",
                indicator.animate && "transition-[transform,width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                indicator.ready ? "opacity-100" : "opacity-0"
              )}
            />
            {PERIOD_TABS.map((tab) => {
              const isActive = periodType === tab.value;
              const isCustom = tab.value === "custom";
              return (
                <button
                  key={tab.value}
                  ref={(el) => {
                    buttonRefs.current[tab.value] = el;
                  }}
                  type="button"
                  aria-pressed={isActive}
                  aria-expanded={isCustom ? customPopoverOpen : undefined}
                  aria-controls={isCustom ? "custom-period-popover" : undefined}
                  onClick={() => handleTabClick(tab.value)}
                  className={cn(
                    "relative z-10 inline-flex items-center gap-1.5 h-full px-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {isCustom && <Calendar className="w-3.5 h-3.5 flex-shrink-0" />}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          ref={popoverRef}
          id="custom-period-popover"
          role="dialog"
          aria-label="Période personnalisée"
          aria-hidden={!customPopoverOpen}
          data-open={customPopoverOpen ? "true" : "false"}
          className="filter-popover absolute right-0 top-full mt-2 z-20 w-[320px] sm:w-[360px] bg-card border border-border rounded-2xl shadow-lg p-4"
        >
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-foreground">Période personnalisée</p>
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setCustomPopoverOpen(false)}
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Du</span>
              <DatePicker
                value={customFrom}
                onChange={onCustomFromChange}
                placeholder="Début"
                align="left"
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Au</span>
              <DatePicker
                value={customTo}
                onChange={onCustomToChange}
                placeholder="Fin"
                minDate={customFrom}
                align="right"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-border">
            <button
              type="button"
              disabled={!customFrom && !customTo}
              onClick={() => {
                onCustomFromChange(undefined);
                onCustomToChange(undefined);
              }}
              className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:pointer-events-none px-2 py-1.5 rounded-lg hover:bg-muted transition-colors"
            >
              Effacer
            </button>
            <button
              type="button"
              onClick={() => setCustomPopoverOpen(false)}
              className="bg-primary text-primary-foreground rounded-lg px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
            >
              Appliquer
            </button>
          </div>
        </div>
      </div>

      <MultiSelect
        label="Toutes les formations"
        options={formationOptions}
        selectedValues={selectedFormationIds}
        onChange={onFormationsChange}
        className="w-56"
        icon={<Layers className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
        buttonClassName="h-10 rounded-xl bg-card shadow-sm text-xs font-medium hover:bg-muted"
      />

      <div className="relative group flex-shrink-0">
        <button
          type="button"
          disabled={!hasActiveFilters}
          aria-label="Réinitialiser les filtres"
          onClick={handleResetClick}
          className={cn(
            "inline-flex items-center justify-center w-10 h-10 rounded-xl border border-border bg-card shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            hasActiveFilters
              ? "text-primary hover:bg-primary-soft active:scale-95 motion-reduce:active:scale-100 cursor-pointer"
              : "text-muted-foreground opacity-40 cursor-not-allowed"
          )}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        {hasActiveFilters && (
          <span
            role="tooltip"
            className="pointer-events-none absolute right-0 top-full mt-2 px-2.5 py-1 rounded-lg bg-foreground text-background text-[11px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-md z-20"
          >
            Réinitialiser les filtres
          </span>
        )}
      </div>
    </div>
  );
}

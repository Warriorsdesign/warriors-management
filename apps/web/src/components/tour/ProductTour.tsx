"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Layers,
  Settings,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useSession, markTourCompleted } from "@/lib/hooks/useSession";
import { useUIStore } from "@/lib/store/useUIStore";
import { cn } from "@/lib/utils";
import { buildTourSteps, type TourStep, type TourStepIcon } from "./tourSteps";

const ICON_MAP: Record<TourStepIcon, React.ComponentType<{ className?: string }>> = {
  sparkles: Sparkles,
  dashboard: LayoutDashboard,
  gestion: Layers,
  finances: BarChart3,
  admin: Settings,
  topbar: SlidersHorizontal,
};

const SPOTLIGHT_PADDING = 8;
const MOBILE_BREAKPOINT = 768;

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

function measureRect(selector: string | undefined): TargetRect | null {
  if (!selector || typeof document === "undefined") return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = clamp(r.top - SPOTLIGHT_PADDING, 4, vh - 4);
  const left = clamp(r.left - SPOTLIGHT_PADDING, 4, vw - 4);
  const right = clamp(r.right + SPOTLIGHT_PADDING, 4, vw - 4);
  const bottom = clamp(r.bottom + SPOTLIGHT_PADDING, 4, vh - 4);

  return {
    top,
    left,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ProductTour() {
  const pathname = usePathname();
  const { user, organization, permissions, isLoading } = useSession();

  const isSidebarCollapsed = useUIStore((s) => s.isSidebarCollapsed);
  const setSidebarCollapsed = useUIStore((s) => s.setSidebarCollapsed);
  const openMobileMenu = useUIStore((s) => s.openMobileMenu);
  const closeMobileMenu = useUIStore((s) => s.closeMobileMenu);

  const [isOpen, setIsOpen] = useState(false);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 1280, height: 800 });
  const [cardHeight, setCardHeight] = useState(220);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const autoStartedRef = useRef(false);
  const savedCollapsedRef = useRef<boolean | null>(null);
  const maskId = useId().replace(/:/g, "");

  const currentStep = steps[stepIndex] ?? null;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const isMobile = viewport.width < MOBILE_BREAKPOINT;

  const openTour = useCallback(() => {
    if (!user) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const mobile = window.innerWidth < MOBILE_BREAKPOINT;
    if (!mobile) {
      savedCollapsedRef.current = useUIStore.getState().isSidebarCollapsed;
      if (savedCollapsedRef.current) {
        setSidebarCollapsed(false);
      }
    } else {
      savedCollapsedRef.current = null;
    }

    const candidates = buildTourSteps({
      firstName: user.firstName,
      organizationName: organization?.name,
      permissions,
    });

    const filtered = candidates.filter((step) => {
      if (!step.selector) return true;
      return Boolean(document.querySelector(step.selector));
    });

    if (filtered.length === 0) return;

    setViewport({ width: window.innerWidth, height: window.innerHeight });
    setSteps(filtered);
    setStepIndex(0);
    setTargetRect(null);
    setIsOpen(true);
  }, [user, organization?.name, permissions, setSidebarCollapsed]);

  const closeTour = useCallback(
    (persist: boolean) => {
      setIsOpen(false);
      setTargetRect(null);

      const dialogEl = dialogRef.current;
      if (dialogEl && typeof dialogEl.hidePopover === "function") {
        try {
          if (dialogEl.matches(":popover-open")) {
            dialogEl.hidePopover();
          }
        } catch {
          // Ignore when popover API is unavailable or already hidden.
        }
      }

      if (window.innerWidth < MOBILE_BREAKPOINT) {
        closeMobileMenu();
      } else if (savedCollapsedRef.current !== null) {
        setSidebarCollapsed(savedCollapsedRef.current);
        savedCollapsedRef.current = null;
      }

      const prevFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prevFocus && prevFocus.isConnected) {
        requestAnimationFrame(() => prevFocus.focus());
      }

      if (persist && user && user.tourCompletedAt === null) {
        void markTourCompleted(true).catch(() => undefined);
      }
    },
    [closeMobileMenu, setSidebarCollapsed, user]
  );

  // Auto-start once on the dashboard for users who have not completed the tour yet.
  useEffect(() => {
    if (isLoading || !user || !organization) return;
    if (pathname !== "/" || user.tourCompletedAt !== null || autoStartedRef.current) return;

    autoStartedRef.current = true;
    const timer = window.setTimeout(() => {
      openTour();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isLoading, user, organization, pathname, openTour]);

  // Promote the overlay into the top layer when supported (native Popover API).
  useEffect(() => {
    const dialogEl = dialogRef.current;
    if (!dialogEl) return;

    if (isOpen) {
      if ("showPopover" in dialogEl && typeof dialogEl.showPopover === "function") {
        try {
          if (!dialogEl.matches(":popover-open")) {
            dialogEl.showPopover();
          }
        } catch {
          // Fallback to fixed z-[100] overlay.
        }
      }
    }
  }, [isOpen]);

  // Sync sidebar/mobile drawer state with the active step.
  useEffect(() => {
    if (!isOpen || !currentStep) return;

    if (window.innerWidth < MOBILE_BREAKPOINT) {
      if (currentStep.requiresSidebar) {
        openMobileMenu();
      } else {
        closeMobileMenu();
      }
    } else if (currentStep.requiresSidebar && isSidebarCollapsed) {
      setSidebarCollapsed(false);
    }
  }, [isOpen, currentStep, isSidebarCollapsed, openMobileMenu, closeMobileMenu, setSidebarCollapsed]);

  // Measure target rect and keep it synchronized with resize/scroll/transitions.
  useEffect(() => {
    if (!isOpen || !currentStep) return;

    const updateMeasurements = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      if (!currentStep.selector) {
        setTargetRect(null);
        return;
      }
      setTargetRect(measureRect(currentStep.selector));
    };

    if (currentStep.selector) {
      const target = document.querySelector<HTMLElement>(currentStep.selector);
      target?.scrollIntoView({
        block: "nearest",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    }

    updateMeasurements();
    const rafId = window.requestAnimationFrame(updateMeasurements);
    const settleTimer = window.setTimeout(updateMeasurements, 320);

    window.addEventListener("resize", updateMeasurements);
    window.addEventListener("scroll", updateMeasurements, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", updateMeasurements);
      window.removeEventListener("scroll", updateMeasurements, true);
    };
  }, [isOpen, currentStep]);

  // Measure card height so positioning clamps cleanly inside the viewport.
  useLayoutEffect(() => {
    if (!isOpen || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.height > 0) {
      setCardHeight(rect.height);
    }
  }, [isOpen, stepIndex, viewport.width]);

  // Route focus to the primary button whenever the tour opens or changes step.
  useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      primaryButtonRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, stepIndex]);

  const handleNext = useCallback(() => {
    if (isLast) {
      closeTour(true);
    } else {
      setStepIndex((idx) => Math.min(idx + 1, steps.length - 1));
    }
  }, [isLast, closeTour, steps.length]);

  const handlePrev = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  // Keyboard navigation: Escape to dismiss, ArrowRight/ArrowLeft to step.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour(true);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      } else if (event.key === "ArrowLeft" && stepIndex > 0) {
        event.preventDefault();
        handlePrev();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, stepIndex, closeTour, handleNext, handlePrev]);

  const cardStyle = useMemo<React.CSSProperties>(() => {
    const cardWidth = Math.min(360, viewport.width - 24);
    const baseStyle: React.CSSProperties = { width: `${cardWidth}px` };

    if (!currentStep || currentStep.placement === "center" || !targetRect) {
      return {
        ...baseStyle,
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
      };
    }

    if (isMobile) {
      return {
        left: "12px",
        right: "12px",
        bottom: "16px",
        width: "auto",
      };
    }

    if (currentStep.placement === "right") {
      const left = clamp(targetRect.left + targetRect.width + 18, 16, viewport.width - cardWidth - 16);
      const top = clamp(targetRect.top, 16, viewport.height - cardHeight - 16);
      return { ...baseStyle, top: `${top}px`, left: `${left}px` };
    }

    // Bottom placement (right-aligned with target, clamped inside viewport).
    const top = clamp(targetRect.top + targetRect.height + 14, 16, viewport.height - cardHeight - 16);
    const desiredLeft = targetRect.left + targetRect.width - cardWidth;
    const left = clamp(desiredLeft, 16, viewport.width - cardWidth - 16);
    return { ...baseStyle, top: `${top}px`, left: `${left}px` };
  }, [currentStep, targetRect, viewport, isMobile, cardHeight]);

  if (!isOpen || !currentStep) {
    return (
      <dialog
        ref={dialogRef}
        {...({ popover: "manual" } as Record<string, string>)}
        data-open="false"
        className="product-tour-overlay"
        aria-hidden="true"
      />
    );
  }

  const StepIcon = ICON_MAP[currentStep.icon];

  return (
    <dialog
      ref={dialogRef}
      {...({ popover: "manual" } as Record<string, string>)}
      data-open="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-tour-title"
      aria-describedby="product-tour-desc"
      className="product-tour-overlay z-[100]"
    >
      {/* Full-viewport dim layer with crisp rounded SVG spotlight cutout */}
      <svg
        aria-hidden="true"
        className="fixed inset-0 h-full w-full pointer-events-auto"
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
        preserveAspectRatio="none"
        onClick={(e) => e.stopPropagation()}
      >
        <defs>
          <mask id={`tour-mask-${maskId}`}>
            <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="14"
                ry="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.width}
          height={viewport.height}
          fill="rgba(15, 23, 42, 0.56)"
          mask={`url(#tour-mask-${maskId})`}
        />
      </svg>

      {/* Highlight frame around the active DOM target */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="product-tour-ring"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
          }}
        />
      )}

      {/* Guided tour card */}
      <div
        ref={cardRef}
        style={cardStyle}
        className="product-tour-card z-[101] bg-card border border-border rounded-2xl shadow-2xl p-5"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-primary-soft text-primary flex items-center justify-center flex-shrink-0">
              <StepIcon className="w-4 h-4" />
            </div>
            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              Étape {stepIndex + 1} sur {steps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => closeTour(true)}
            aria-label="Fermer la visite guidée"
            className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h2 id="product-tour-title" className="text-base font-bold text-foreground mb-1.5 leading-snug">
          {currentStep.title}
        </h2>
        <p id="product-tour-desc" className="text-sm text-muted-foreground leading-relaxed mb-5">
          {currentStep.description}
        </p>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {steps.map((s, idx) => (
                <span
                  key={s.id}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-200",
                    idx === stepIndex ? "w-4 bg-primary" : "w-1.5 bg-border"
                  )}
                />
              ))}
            </div>
            {!isLast && (
              <button
                type="button"
                onClick={() => closeTour(true)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
              >
                Passer
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {!isFirst && (
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-full border border-border bg-card text-xs font-medium text-foreground hover:bg-secondary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Précédent
              </button>
            )}
            <button
              ref={primaryButtonRef}
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1 h-9 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {isFirst ? "Commencer" : isLast ? "Terminer" : "Suivant"}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Building2, GraduationCap, Layers, Lock, Users } from "lucide-react";
import { useCan } from "@/lib/hooks/useSession";
import type { OnboardingPrereqStep, PrerequisiteIssue, PrerequisiteKind } from "@/lib/business/prerequisites";
import { cn } from "@/lib/utils";

const ICON_BY_KIND: Record<PrerequisiteKind, React.ComponentType<{ className?: string }>> = {
  center: Building2,
  formation: Layers,
  class: Users,
  open_class: Users,
  student: GraduationCap,
};

interface PrerequisiteNoticeProps {
  issue: PrerequisiteIssue;
  onClose?: () => void;
  onNavigateStep?: (step: OnboardingPrereqStep) => void;
  className?: string;
}

export function PrerequisiteNotice({
  issue,
  onClose,
  onNavigateStep,
  className,
}: PrerequisiteNoticeProps) {
  const canCreate = useCan(issue.requiredPermission.resource, issue.requiredPermission.action);
  const Icon = ICON_BY_KIND[issue.missing];

  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card p-6 text-center space-y-4",
        className
      )}
    >
      <div className="w-12 h-12 rounded-2xl bg-primary-soft text-primary flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6" />
      </div>

      <div className="space-y-1.5 max-w-md mx-auto">
        <h3 className="text-base font-bold text-foreground">{issue.title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{issue.description}</p>
      </div>

      {onNavigateStep && issue.onboardingStep ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              Fermer
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onNavigateStep(issue.onboardingStep!);
            }}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity shadow-sm"
          >
            {issue.actionLabel}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : canCreate ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              Fermer
            </button>
          )}
          <Link
            href={issue.href}
            onClick={onClose}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity shadow-sm"
          >
            {issue.actionLabel}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-muted border border-border text-xs text-muted-foreground">
            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{issue.noPermissionHint}</span>
          </div>
          {onClose && (
            <div>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:bg-muted transition-colors"
              >
                Fermer
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

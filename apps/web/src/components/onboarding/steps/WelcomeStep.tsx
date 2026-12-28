"use client";

import React from "react";
import { BadgeCheck, FileSpreadsheet, SkipForward, Sparkles, TimerReset } from "lucide-react";
import type { OnboardingStateDTO } from "@/lib/api/types";
import { ONBOARDING_STEPS } from "@/lib/onboarding/steps";

const CONFIGURABLE_KEYS = new Set(["appearance", "centers", "formations", "classes", "users", "students"]);

const fmtLimit = (n: number, noun: string) =>
  n === -1 ? `${noun} illimités` : `jusqu'à ${new Intl.NumberFormat("fr-FR").format(n)} ${noun}`;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

const TIPS = [
  {
    icon: SkipForward,
    title: "Chaque étape est facultative.",
    text: "Passez-la et complétez-la plus tard depuis les pages de l’application.",
  },
  {
    icon: TimerReset,
    title: "Votre progression est sauvegardée.",
    text: "Quittez à tout moment : l’assistant reprendra exactement là où vous l’avez laissé.",
  },
  {
    icon: FileSpreadsheet,
    title: "Importez vos fichiers Excel.",
    text: "Formations, classes et étudiants s’importent rapidement avec contrôle avant ajout.",
  },
];

export function WelcomeStep({ state }: { state: OnboardingStateDTO }) {
  const configurable = ONBOARDING_STEPS.filter((s) => CONFIGURABLE_KEYS.has(s.key));

  return (
    <div className="space-y-6 max-w-xl">
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-muted-foreground">
          Configuration de {state.organizationName}
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground leading-[1.12]">
          Configurez, organisez et{" "}
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-primary text-primary-foreground align-middle mx-0.5 shadow-sm">
            <Sparkles className="w-4 h-4" />
          </span>{" "}
          pilotez votre centre
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          En quelques minutes, mettez en place les données essentielles pour suivre vos inscriptions, vos paiements et vos équipes au quotidien.
        </p>
      </div>

      <div className="space-y-2.5">
        {TIPS.map((tip) => (
          <div
            key={tip.title}
            className="flex items-start gap-3.5 rounded-2xl border border-border bg-background p-4"
          >
            <span className="w-9 h-9 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <tip.icon className="w-4 h-4" />
            </span>
            <p className="text-sm text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground">{tip.title}</span>{" "}
              {tip.text}
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Parcours de configuration
        </p>
        <ol className="flex flex-wrap gap-2">
          {configurable.map((step, i) => (
            <li
              key={step.key}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-card text-xs font-medium text-foreground"
            >
              <span className="text-primary font-semibold tabular-nums">{i + 1}</span>
              {step.label}
            </li>
          ))}
        </ol>
      </div>

      {state.limits && (
        <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-primary-soft text-primary text-xs font-medium">
          <BadgeCheck className="w-4 h-4 shrink-0" />
          <span>
            {titleCase(state.limits.planName)} : {capitalize(fmtLimit(state.limits.maxCenters, "centres"))},{" "}
            {fmtLimit(state.limits.maxStudents, "étudiants")}
          </span>
        </div>
      )}
    </div>
  );
}

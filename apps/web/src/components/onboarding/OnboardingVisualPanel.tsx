"use client";

import React from "react";
import {
  Building,
  CheckCircle2,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Palette,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import type { OnboardingStateDTO } from "@/lib/api/types";
import type { OnboardingStepKey } from "@/lib/onboarding/steps";

interface StepCopy {
  title: string;
  subtitle: string;
}

const STEP_COPY: Record<OnboardingStepKey, StepCopy> = {
  welcome: {
    title: "Votre espace prêt en quelques minutes",
    subtitle: "Paramétrez l'essentiel à votre rythme, sans rien bloquer.",
  },
  appearance: {
    title: "À l'image de votre établissement",
    subtitle: "La couleur choisie s'applique instantanément à toute votre équipe.",
  },
  centers: {
    title: "Centralisez tous vos sites",
    subtitle: "Chaque classe, dépense et utilisateur est rattaché à son centre.",
  },
  formations: {
    title: "Structurez vos programmes",
    subtitle: "Durées, niveaux et coûts prêts pour le calcul automatique des échéanciers.",
  },
  classes: {
    title: "Ouvrez vos cohortes",
    subtitle: "Capacités et statuts calculés automatiquement selon les inscrits.",
  },
  users: {
    title: "Donnez accès à votre équipe",
    subtitle: "Attribuez les bons rôles et le bon périmètre par centre.",
  },
  students: {
    title: "Accueillez vos apprenants",
    subtitle: "Ajoutez-les un par un ou importez votre liste Excel en une fois.",
  },
  summary: {
    title: "Tout est prêt pour démarrer",
    subtitle: "Accédez à votre tableau de bord et suivez votre activité au quotidien.",
  },
};

function fmtCount(n: number) {
  return new Intl.NumberFormat("fr-FR").format(n);
}

function StepPreviewCard({ step, state }: { step: OnboardingStepKey; state: OnboardingStateDTO }) {
  if (step === "appearance") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <Palette className="w-4 h-4" /> Aperçu en direct
          </span>
          <span className="w-3 h-3 rounded-full bg-primary ring-2 ring-white/40" />
        </div>
        <div className="rounded-xl bg-white p-3.5 text-foreground space-y-2.5 shadow-lg">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-bold">
              WM
            </span>
            <div className="min-w-0 flex-1">
              <div className="h-2 w-24 rounded bg-secondary" />
              <div className="h-1.5 w-16 rounded bg-muted mt-1.5" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-primary-soft text-primary text-[11px] font-semibold">
              Tableau de bord
            </span>
            <span className="px-2.5 py-1 rounded-md bg-muted text-muted-foreground text-[11px]">
              Étudiants
            </span>
          </div>
          <div className="pt-1 flex justify-end">
            <span className="px-3 py-1 rounded-full bg-primary text-primary-foreground text-[11px] font-semibold">
              Action principale
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (step === "centers") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <Building className="w-4 h-4" /> Centres configurés
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold tabular-nums">
            {fmtCount(state.counts.centers)}
          </span>
        </div>
        <p className="text-3xl font-bold tabular-nums tracking-tight">
          {fmtCount(state.counts.centers)}{" "}
          <span className="text-sm font-normal text-white/60">
            centre{state.counts.centers > 1 ? "s" : ""}
          </span>
        </p>
        <p className="text-xs text-white/65 leading-relaxed">
          Un seul tableau de bord pour piloter un site unique ou plusieurs centres séparément.
        </p>
      </div>
    );
  }

  if (step === "formations") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <Layers className="w-4 h-4" /> Programmes actifs
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold tabular-nums">
            {fmtCount(state.counts.formations)}
          </span>
        </div>
        <p className="text-3xl font-bold tabular-nums tracking-tight">
          {fmtCount(state.counts.formations)}{" "}
          <span className="text-sm font-normal text-white/60">
            formation{state.counts.formations > 1 ? "s" : ""}
          </span>
        </p>
        <div className="flex items-center gap-2 text-xs text-white/70 pt-1">
          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
          <span>Import Excel disponible avec validation ligne par ligne.</span>
        </div>
      </div>
    );
  }

  if (step === "classes") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <Users className="w-4 h-4" /> Cohortes ouvertes
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold tabular-nums">
            {fmtCount(state.counts.classes)}
          </span>
        </div>
        <p className="text-3xl font-bold tabular-nums tracking-tight">
          {fmtCount(state.counts.classes)}{" "}
          <span className="text-sm font-normal text-white/60">
            classe{state.counts.classes > 1 ? "s" : ""}
          </span>
        </p>
        <p className="text-xs text-white/65 leading-relaxed">
          Le statut Ouverte ou Complète se met à jour automatiquement à chaque inscription.
        </p>
      </div>
    );
  }

  if (step === "users") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <UserPlus className="w-4 h-4" /> Membres de l&apos;équipe
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold tabular-nums">
            {fmtCount(state.counts.users)}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {["ADMIN", "GESTIONNAIRE", "COMPTABLE"].map((role) => (
            <span
              key={role}
              className="px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[10px] font-semibold tracking-wider"
            >
              {role}
            </span>
          ))}
        </div>
        <p className="text-xs text-white/65 leading-relaxed">
          Chaque rôle voit uniquement les modules et les centres qui lui sont autorisés.
        </p>
      </div>
    );
  }

  if (step === "students") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <GraduationCap className="w-4 h-4" /> Apprenants inscrits
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-xs font-semibold tabular-nums">
            {fmtCount(state.counts.students)}
          </span>
        </div>
        <p className="text-3xl font-bold tabular-nums tracking-tight">
          {fmtCount(state.counts.students)}{" "}
          <span className="text-sm font-normal text-white/60">
            étudiant{state.counts.students > 1 ? "s" : ""}
          </span>
        </p>
        <div className="flex items-center gap-2 text-xs text-white/70 pt-1">
          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
          <span>Chaque échéancier se génère automatiquement à l&apos;inscription.</span>
        </div>
      </div>
    );
  }

  if (step === "summary") {
    const rows = [
      { label: "Centres", value: state.counts.centers },
      { label: "Formations", value: state.counts.formations },
      { label: "Classes", value: state.counts.classes },
      { label: "Équipe", value: state.counts.users },
      { label: "Étudiants", value: state.counts.students },
    ];
    return (
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="w-4 h-4" /> Configuration terminée
        </div>
        <div className="divide-y divide-white/10">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between py-2 text-xs">
              <span className="text-white/70">{row.label}</span>
              <span className="font-semibold text-white tabular-nums">{fmtCount(row.value)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
        <Sparkles className="w-4 h-4" /> Bienvenue dans l&apos;assistant
      </div>
      <div className="space-y-2.5 pt-1">
        {[
          "Configuration guidée étape par étape",
          "Import Excel vérifié avant insertion",
          "Reprise automatique à tout moment",
        ].map((line) => (
          <div key={line} className="flex items-center gap-2.5 text-xs text-white/85">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OnboardingVisualPanel({
  step,
  state,
}: {
  step: OnboardingStepKey;
  state: OnboardingStateDTO;
}) {
  const copy = STEP_COPY[step];

  return (
    <div className="relative h-full rounded-[22px] overflow-hidden bg-[#0D0B12] text-white p-7 flex flex-col justify-between select-none">
      {/* Halos atmosphériques réactifs à la couleur du thème de l'organisation */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `
            radial-gradient(85% 55% at 88% 8%, color-mix(in srgb, var(--primary) 52%, transparent), transparent 68%),
            radial-gradient(75% 55% at 12% 96%, color-mix(in srgb, var(--primary) 34%, transparent), transparent 66%),
            linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)
          `,
          backgroundSize: "100% 100%, 100% 100%, 36px 36px, 36px 36px",
        }}
      />

      {/* Haut : marque + organisation */}
      <div className="relative z-10 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg ring-1 ring-white/15 shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-tight truncate">Warriors Management</p>
          <p className="text-xs text-white/60 truncate">{state.organizationName}</p>
        </div>
      </div>

      {/* Centre : carte vitrée dynamique selon l'étape */}
      <div
        key={step}
        className="relative z-10 my-4 rounded-2xl bg-white/[0.06] border border-white/10 backdrop-blur-md p-5 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.8)] animate-fade-in-up"
      >
        <StepPreviewCard step={step} state={state} />
      </div>

      {/* Bas : message de contexte + synthèse chiffrée */}
      <div className="relative z-10 space-y-4">
        <div>
          <h3 className="text-lg font-bold tracking-tight leading-snug">{copy.title}</h3>
          <p className="text-xs text-white/65 mt-1.5 leading-relaxed">{copy.subtitle}</p>
        </div>
        <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/10 text-[11px] text-white/80 tabular-nums">
          <span>
            {fmtCount(state.counts.centers)} centre{state.counts.centers > 1 ? "s" : ""}
          </span>
          <span className="text-white/30">·</span>
          <span>
            {fmtCount(state.counts.formations)} formation{state.counts.formations > 1 ? "s" : ""}
          </span>
          <span className="text-white/30">·</span>
          <span>
            {fmtCount(state.counts.students)} étudiant{state.counts.students > 1 ? "s" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ChevronRight, Loader2, LogOut, SkipForward } from "lucide-react";
import { ApiClientError } from "@/lib/api/client";
import { useOnboarding, saveOnboardingProgress, completeOnboarding } from "@/lib/hooks/useOnboarding";
import { ONBOARDING_STEPS, SKIPPABLE_STEP_KEYS, stepIndex, type OnboardingStepKey } from "@/lib/onboarding/steps";
import type { OnboardingStateDTO } from "@/lib/api/types";
import { useUIStore } from "@/lib/store/useUIStore";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { primaryButtonClass } from "./shared";
import { OnboardingVisualPanel } from "./OnboardingVisualPanel";
import { WelcomeStep } from "./steps/WelcomeStep";
import { AppearanceStep } from "./steps/AppearanceStep";
import { CentersStep } from "./steps/CentersStep";
import { FormationsStep } from "./steps/FormationsStep";
import { ClassesStep } from "./steps/ClassesStep";
import { UsersStep } from "./steps/UsersStep";
import { StudentsStep } from "./steps/StudentsStep";
import { SummaryStep } from "./steps/SummaryStep";

const COUNT_BY_STEP: Partial<Record<OnboardingStepKey, keyof OnboardingStateDTO["counts"]>> = {
  centers: "centers",
  formations: "formations",
  classes: "classes",
  users: "users",
  students: "students",
};

function isSkippable(key: OnboardingStepKey) {
  return (SKIPPABLE_STEP_KEYS as readonly string[]).includes(key);
}

export function OnboardingWizard() {
  const router = useRouter();
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const { state, error, isLoading } = useOnboarding();
  const [step, setStep] = useState<OnboardingStepKey>("welcome");
  const [skipped, setSkipped] = useState<OnboardingStepKey[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isLeaveOpen, setIsLeaveOpen] = useState(false);
  // Tant que l'étape enregistrée n'est pas appliquée, rien n'est affiché : sinon l'écran
  // "Bienvenue" apparaîtrait un instant et un clic partirait de la mauvaise étape.
  const [isReady, setIsReady] = useState(false);

  // Reprise : l'étape et les étapes ignorées viennent de la base, une seule fois au chargement.
  useEffect(() => {
    if (!state || isReady) return;
    setStep(state.step ?? "welcome");
    setSkipped(state.skippedSteps);
    setIsReady(true);
    if (state.status === "non_commence") saveOnboardingProgress({ step: state.step ?? "welcome" }).catch(() => undefined);
  }, [state, isReady]);

  if (error) {
    const forbidden = error instanceof ApiClientError && error.status === 403;
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md bg-card border border-border rounded-[24px] p-8 text-center space-y-4 shadow-sm">
          <h1 className="text-xl font-bold text-foreground">{forbidden ? "Accès réservé" : "Une erreur est survenue"}</h1>
          <p className="text-sm text-muted-foreground">
            {forbidden
              ? "La configuration de l'organisation est réservée aux administrateurs."
              : "Impossible de charger l'assistant de configuration."}
          </p>
          <Link href="/" className={primaryButtonClass}>Accéder à mon espace</Link>
        </div>
      </div>
    );
  }

  if (isLoading || !state || !isReady) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-3 sm:p-5 lg:p-8">
        <div className="w-full max-w-[1240px] bg-card border border-border rounded-[28px] shadow-[0_30px_80px_-28px_rgba(15,23,42,0.18)] overflow-hidden grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] min-h-[620px] lg:h-[min(860px,calc(100dvh-4rem))]">
          <div className="hidden lg:block min-h-0 h-full p-3 pr-0">
            <Skeleton className="h-full w-full rounded-[22px]" />
          </div>
          <div className="min-h-0 h-full p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <Skeleton className="h-2 w-64 rounded-full" />
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-40 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
            <div className="flex justify-between">
              <Skeleton className="h-11 w-24 rounded-full" />
              <Skeleton className="h-11 w-40 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const index = stepIndex(step);
  const current = ONBOARDING_STEPS[index];
  const isLast = index === ONBOARDING_STEPS.length - 1;
  const countKey = COUNT_BY_STEP[step];
  const hasItems = countKey ? state.counts[countKey] > 0 : true;
  // L'utilisateur connecté compte déjà pour 1 : l'étape Utilisateurs est "vide" tant qu'il est seul.
  const stepIsEmpty = step === "users" ? state.counts.users <= 1 : !hasItems;
  const showSkipNext = !isLast && stepIsEmpty && current.skippable;

  const persist = async (nextStep: OnboardingStepKey, nextSkipped: OnboardingStepKey[]) => {
    setIsSaving(true);
    try {
      await saveOnboardingProgress({ step: nextStep, skippedSteps: nextSkipped });
      return true;
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Impossible d'enregistrer la progression.", "error");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const goTo = async (target: OnboardingStepKey, nextSkipped = skipped) => {
    setSkipped(nextSkipped);
    setStep(target);
    scrollAreaRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    window.scrollTo({ top: 0, behavior: "smooth" });
    await persist(target, nextSkipped);
  };

  const handleNext = () => {
    const nextSkipped = isSkippable(step)
      ? stepIsEmpty
        ? Array.from(new Set([...skipped, step]))
        : skipped.filter((s) => s !== step)
      : skipped;
    goTo(ONBOARDING_STEPS[index + 1].key, nextSkipped);
  };

  const handleFinish = async () => {
    setIsSaving(true);
    try {
      await completeOnboarding(skipped);
      router.push("/");
      router.refresh();
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
      setIsSaving(false);
    }
  };

  const handleLater = async () => {
    if (await persist(step, skipped)) router.push("/");
  };

  const handleSkipAll = async () => {
    const empty = ONBOARDING_STEPS.filter((s) => {
      if (!s.skippable) return false;
      const key = COUNT_BY_STEP[s.key];
      return s.key === "users" ? state.counts.users <= 1 : key ? state.counts[key] === 0 : false;
    }).map((s) => s.key);
    setSkipped(empty);
    setIsSaving(true);
    try {
      await completeOnboarding(empty);
      router.push("/");
      router.refresh();
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-3 sm:p-5 lg:p-8">
      <div className="w-full max-w-[1240px] bg-card border border-border rounded-[28px] shadow-[0_30px_80px_-28px_rgba(15,23,42,0.18)] overflow-hidden grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:h-[min(860px,calc(100dvh-4rem))]">
        {/* Colonne gauche : panneau visuel réactif au thème */}
        <div className="hidden lg:block min-h-0 h-full p-3 pr-0">
          <OnboardingVisualPanel step={step} state={state} />
        </div>

        {/* Colonne droite : progression segmentée, contenu et navigation */}
        <div className="flex flex-col min-w-0 min-h-0 h-full lg:overflow-hidden">
          <header className="px-6 sm:px-8 lg:px-10 pt-6 pb-4 border-b border-border flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div
                role="progressbar"
                aria-label="Progression de la configuration"
                aria-valuemin={1}
                aria-valuenow={index + 1}
                aria-valuemax={ONBOARDING_STEPS.length}
                className="flex items-center gap-1.5"
              >
                {ONBOARDING_STEPS.map((s, i) => {
                  const isCurrent = i === index;
                  const isSkipped = skipped.includes(s.key) && i < index;
                  const isDone = i < index && !isSkipped;
                  return (
                    <span
                      key={s.key}
                      className={cn(
                        "h-1.5 rounded-full transition-all duration-300",
                        isCurrent
                          ? "w-8 bg-primary"
                          : isDone
                          ? "w-5 bg-primary"
                          : isSkipped
                          ? "w-5 bg-amber-400"
                          : "w-5 bg-secondary"
                      )}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground mt-2 truncate">
                Étape {index + 1} sur {ONBOARDING_STEPS.length} · <span className="font-medium text-foreground">{current.label}</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {state.status !== "termine" && !isLast && (
                <button
                  type="button"
                  onClick={() => setIsLeaveOpen(true)}
                  className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  Passer
                </button>
              )}
              <button
                type="button"
                onClick={handleLater}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Plus tard</span>
              </button>
            </div>
          </header>

          <div ref={scrollAreaRef} className="flex-1 min-h-0 lg:overflow-y-auto px-6 sm:px-8 lg:px-10 pt-6 pb-8 space-y-5">
            {state.status === "termine" && !isLast && (
              <p className="text-xs text-muted-foreground bg-muted border border-border rounded-xl px-4 py-2.5">
                Votre organisation est déjà configurée : utilisez l’assistant pour compléter vos données ou importer un fichier Excel.
              </p>
            )}

            <main key={step} className="animate-fade-in-up">
              {step === "welcome" && <WelcomeStep state={state} />}
              {step === "appearance" && <AppearanceStep />}
              {step === "centers" && <CentersStep limits={state.limits} />}
              {step === "formations" && <FormationsStep onGoToStep={goTo} />}
              {step === "classes" && <ClassesStep onGoToStep={goTo} />}
              {step === "users" && <UsersStep />}
              {step === "students" && <StudentsStep limits={state.limits} studentCount={state.counts.activeStudents} onGoToStep={goTo} />}
              {step === "summary" && <SummaryStep state={state} skippedSteps={skipped} />}
            </main>
          </div>

          <footer className="px-6 sm:px-8 lg:px-10 py-4 border-t border-border bg-card flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => goTo(ONBOARDING_STEPS[index - 1].key)}
              disabled={index === 0 || isSaving}
              className={cn(
                "h-11 px-5 rounded-full bg-muted text-foreground text-sm font-medium hover:bg-secondary transition-colors disabled:opacity-50",
                index === 0 && "invisible"
              )}
            >
              Retour
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                disabled={isSaving}
                className="h-11 pl-1.5 pr-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold shadow-sm hover:opacity-90 active:scale-[0.98] transition-[transform,opacity] inline-flex items-center gap-3 disabled:opacity-50"
              >
                <span className="w-8 h-8 rounded-full bg-primary-foreground text-primary flex items-center justify-center shrink-0">
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                </span>
                Accéder à mon espace
              </button>
            ) : showSkipNext ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={isSaving}
                className="h-11 px-5 rounded-full border border-border bg-card text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors inline-flex items-center gap-2 disabled:opacity-50"
              >
                Passer cette étape
                <SkipForward className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                disabled={isSaving}
                className="h-11 pl-1.5 pr-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold shadow-sm hover:opacity-90 active:scale-[0.98] transition-[transform,opacity] inline-flex items-center gap-3 disabled:opacity-50"
              >
                <span className="w-8 h-8 rounded-full bg-primary-foreground text-primary flex items-center justify-center shrink-0">
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
                </span>
                {step === "welcome" ? "Commencer" : "Continuer"}
              </button>
            )}
          </footer>
        </div>
      </div>

      <Modal isOpen={isLeaveOpen} onClose={() => setIsLeaveOpen(false)} title="Passer la configuration ?">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            L’assistant ne s’affichera plus à la connexion. Les données déjà créées sont conservées et vous pourrez le relancer
            à tout moment depuis <span className="font-medium text-foreground">Paramètres &gt; Configuration</span>.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsLeaveOpen(false)} className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Continuer la configuration
            </button>
            <button type="button" onClick={handleSkipAll} disabled={isSaving} className={primaryButtonClass}>
              Oui, passer la configuration
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { SignupForm } from "@/components/landing/SignupForm";
import { LoginFormContent } from "@/components/auth/LoginFormContent";

type AuthMode = "login" | "signup";

interface AuthExperienceProps {
  initialMode: AuthMode;
}

const SLIDE_EASING = "ease-[cubic-bezier(0.65,0,0.35,1)]";

const PAGE_TITLES: Record<AuthMode, string> = {
  login: "Se connecter · Warriors Management",
  signup: "Essayer gratuitement · Warriors Management",
};

const OVERLAY_BACKGROUND: React.CSSProperties = {
  backgroundColor: "#0F0F13",
  backgroundImage: `
    radial-gradient(65% 60% at 15% 15%, rgba(255,255,255,0.08), transparent 65%),
    radial-gradient(55% 55% at 85% 85%, rgba(52,211,153,0.10), transparent 65%),
    linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)
  `,
  backgroundSize: "100% 100%, 100% 100%, 36px 36px, 36px 36px",
};

export function AuthExperience({ initialMode }: AuthExperienceProps) {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [hasSwitched, setHasSwitched] = useState(false);

  const loginPanelRef = useRef<HTMLDivElement>(null);
  const signupPanelRef = useRef<HTMLDivElement>(null);
  const overlayLeftRef = useRef<HTMLDivElement>(null);
  const overlayRightRef = useRef<HTMLDivElement>(null);

  const isSignup = mode === "signup";
  const isCompactLoggedOut = mode === "login" && !hasSwitched && searchParams.get("loggedOut") === "1";

  const switchMode = useCallback(
    (next: AuthMode) => {
      if (next === mode) return;
      setHasSwitched(true);
      setMode(next);
      if (typeof window !== "undefined") {
        window.history.pushState({ authMode: next }, "", next === "login" ? "/login" : "/essai");
        document.title = PAGE_TITLES[next];
      }
    },
    [mode]
  );

  // Synchronise avec les boutons Précédent / Suivant du navigateur.
  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      const next: AuthMode = path.startsWith("/essai") ? "signup" : "login";
      setHasSwitched(true);
      setMode(next);
      document.title = PAGE_TITLES[next];
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Empêche le focus clavier (Tab) de rentrer dans un panneau recouvert ou hors champ.
  useEffect(() => {
    if (loginPanelRef.current) loginPanelRef.current.inert = isSignup;
    if (signupPanelRef.current) signupPanelRef.current.inert = !isSignup;
    if (overlayLeftRef.current) overlayLeftRef.current.inert = !isSignup;
    if (overlayRightRef.current) overlayRightRef.current.inert = isSignup;
  }, [isSignup]);

  const panelTransition = hasSwitched
    ? `transition-[transform,opacity] duration-[600ms] ${SLIDE_EASING} motion-reduce:transition-none`
    : "";

  const overlayTransition = hasSwitched
    ? `transition-transform duration-[600ms] ${SLIDE_EASING} motion-reduce:transition-none`
    : "";

  if (isCompactLoggedOut) {
    return (
      <div className="min-h-[100dvh] bg-white sm:bg-[#F4F4F4] sm:px-4 sm:py-8 flex flex-col justify-between sm:justify-center">
        <div className="w-full sm:max-w-[440px] mx-auto bg-white sm:rounded-[28px] sm:shadow-[0_24px_64px_-24px_rgba(15,15,19,0.14)] sm:border sm:border-black/[0.06] px-5 py-7 sm:p-9 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-7">
            <a href="/" className="inline-flex items-center gap-2.5 text-[#111113] hover:opacity-85 transition-opacity">
              <span className="w-9 h-9 rounded-xl bg-[#0F0F13] text-white flex items-center justify-center shadow-sm">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold tracking-tight">Warriors Management</span>
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6B6B73] hover:text-[#111113] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Retour au site
            </a>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#111113] mb-6">
            Se connecter
          </h1>

          <LoginFormContent onSwitchToSignup={() => switchMode("signup")} />
        </div>

        <p className="mt-6 pb-5 sm:pb-0 text-xs text-[#6B6B73] text-center">
          &copy; {new Date().getFullYear()} Warriors Management. Tous droits réservés.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-white sm:bg-[#F4F4F4] md:px-6 md:py-8 flex flex-col justify-between md:justify-center relative overflow-x-clip">
      {/* ================= DESKTOP (>= 768px) : Split-Screen 50/50 + Panneau coulissant ================= */}
      <div className="hidden md:grid md:grid-cols-2 relative z-10 max-w-[1040px] w-full mx-auto bg-white rounded-[28px] shadow-[0_30px_80px_-24px_rgba(15,15,19,0.16)] border border-black/[0.06] overflow-hidden min-h-[680px]">
        {/* Colonne gauche (50%) : Formulaire de Connexion */}
        <div
          ref={loginPanelRef}
          className={[
            "flex flex-col justify-center px-9 py-10 lg:px-14 lg:py-12 will-change-[transform,opacity]",
            panelTransition,
            isSignup
              ? "opacity-0 translate-x-[10%] pointer-events-none"
              : "opacity-100 translate-x-0 pointer-events-auto",
          ].join(" ")}
        >
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B6B73] hover:text-[#111113] transition-colors self-start mb-8"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour au site
          </a>

          <h1 className="text-[28px] font-bold tracking-tight text-[#111113] mb-7">
            Se connecter
          </h1>

          <LoginFormContent
            onSwitchToSignup={() => switchMode("signup")}
            hideDesktopSwitchLink
          />
        </div>

        {/* Colonne droite (50%) : Formulaire d'Inscription */}
        <div
          ref={signupPanelRef}
          className={[
            "flex flex-col justify-center px-9 py-8 lg:px-12 lg:py-9 will-change-[transform,opacity]",
            panelTransition,
            isSignup
              ? "opacity-100 translate-x-0 pointer-events-auto"
              : "opacity-0 -translate-x-[10%] pointer-events-none",
          ].join(" ")}
        >
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B6B73] hover:text-[#111113] transition-colors self-start mb-5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour au site
          </a>

          <h1 className="text-[26px] font-bold tracking-tight text-[#111113] mb-5">
            Créer votre compte
          </h1>

          <SignupForm
            onSwitchToLogin={() => switchMode("login")}
            hideDesktopSwitchLink
          />
        </div>

        {/* Panneau visuel coulissant (50% de large, glisse de droite à gauche à 60 fps) */}
        <div
          aria-hidden="false"
          className={`absolute top-0 bottom-0 left-1/2 w-1/2 z-20 overflow-hidden will-change-transform ${overlayTransition}`}
          style={{ transform: isSignup ? "translateX(-100%)" : "translateX(0%)" }}
        >
          {/* Couche interne double-largeur avec contre-translation fluide (effet fenêtre) */}
          <div
            className={`relative -left-full w-[200%] h-full grid grid-cols-2 will-change-transform ${overlayTransition}`}
            style={{
              ...OVERLAY_BACKGROUND,
              transform: isSignup ? "translateX(50%)" : "translateX(0%)",
            }}
          >
            {/* Courbes décoratives géométriques discrètes */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1040 680"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
            >
              <path
                d="M 0 560 C 180 480, 340 520, 520 420 C 700 320, 860 360, 1040 260"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.5"
              />
              <path
                d="M 0 610 C 200 540, 360 580, 520 490 C 690 390, 880 430, 1040 340"
                fill="none"
                stroke="rgba(52,211,153,0.28)"
                strokeWidth="1.8"
              />
            </svg>

            {/* Face gauche du panneau (visible en mode Inscription) */}
            <div
              ref={overlayLeftRef}
              className={[
                "relative z-10 flex flex-col justify-between p-10 lg:p-12 text-white will-change-[transform,opacity]",
                panelTransition,
                isSignup ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-[16%]",
              ].join(" ")}
            >
              <a
                href="/"
                className="inline-flex items-center gap-2.5 text-white hover:opacity-90 transition-opacity self-start"
              >
                <span className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shadow-sm">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <span className="text-base font-bold tracking-tight">Warriors Management</span>
              </a>

              <div className="my-auto py-8">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-medium text-white/80 mb-5">
                  Accès sécurisé
                </span>
                <h2 className="text-3xl lg:text-[34px] font-bold tracking-tight leading-[1.15]">
                  Déjà inscrit ?
                </h2>
                <p className="mt-4 text-sm text-white/70 leading-relaxed max-w-sm">
                  Connectez-vous avec votre matricule pour retrouver vos centres, vos étudiants et le suivi de vos encaissements.
                </p>
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="mt-8 inline-flex items-center justify-center gap-2 min-h-[46px] px-7 rounded-full bg-white text-[#111113] text-sm font-semibold hover:bg-white/90 active:scale-[0.98] transition-all shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F13]"
                >
                  Se connecter
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-white/50">
                Pilotage unifié des centres de formation.
              </p>
            </div>

            {/* Face droite du panneau (visible en mode Connexion) */}
            <div
              ref={overlayRightRef}
              className={[
                "relative z-10 flex flex-col justify-between p-10 lg:p-12 text-white will-change-[transform,opacity]",
                panelTransition,
                isSignup ? "opacity-0 translate-x-[16%]" : "opacity-100 translate-x-0",
              ].join(" ")}
            >
              <a
                href="/"
                className="inline-flex items-center gap-2.5 text-white hover:opacity-90 transition-opacity self-start"
              >
                <span className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shadow-sm">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <span className="text-base font-bold tracking-tight">Warriors Management</span>
              </a>

              <div className="my-auto py-8">
                <h2 className="text-3xl lg:text-[34px] font-bold tracking-tight leading-[1.15]">
                  Nouveau sur Warriors ?
                </h2>
                <p className="mt-4 text-sm text-white/70 leading-relaxed max-w-sm">
                  Créez gratuitement l&apos;espace de votre établissement et centralisez vos inscriptions, classes et paiements.
                </p>
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="mt-8 inline-flex items-center justify-center gap-2 min-h-[46px] px-7 rounded-full bg-white text-[#111113] text-sm font-semibold hover:bg-white/90 active:scale-[0.98] transition-all shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F13]"
                >
                  Créer un compte
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-white/50">
                Aucune carte bancaire requise.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MOBILE (< 768px) : Sans panneau coulissant, fondu simple ================= */}
      <div className="md:hidden w-full flex-1 flex flex-col bg-white">
        <div
          className="relative overflow-hidden px-5 pt-5 pb-6 rounded-b-[28px] text-white"
          style={OVERLAY_BACKGROUND}
        >
          <div className="relative flex items-center justify-between gap-3">
            <a href="/" className="inline-flex items-center gap-2.5 text-white hover:opacity-90 transition-opacity">
              <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <span className="text-sm font-bold tracking-tight">Warriors Management</span>
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Site
            </a>
          </div>
          <p className="relative mt-3 text-xs text-white/75 leading-relaxed">
            {isSignup
              ? "Créez l'espace de votre établissement en quelques minutes."
              : "Accédez au tableau de bord de votre établissement."}
          </p>
        </div>

        <main
          key={mode}
          className={`flex-1 px-5 py-6 ${hasSwitched ? "auth-mobile-fade" : ""}`}
        >
          <h1 className="text-2xl font-bold tracking-tight text-[#111113] mb-6">
            {isSignup ? "Créer votre compte" : "Se connecter"}
          </h1>

          {isSignup ? (
            <SignupForm onSwitchToLogin={() => switchMode("login")} />
          ) : (
            <LoginFormContent onSwitchToSignup={() => switchMode("signup")} />
          )}
        </main>
      </div>

      {/* Pied de page discret */}
      <p className="relative z-10 mt-6 pb-5 md:pb-0 text-xs text-[#6B6B73] text-center">
        &copy; {new Date().getFullYear()} Warriors Management. Tous droits réservés.
      </p>
    </div>
  );
}

"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Lock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-feedback";
import { apiFetch, ApiClientError, LOGIN_NOTICE_KEY } from "@/lib/api/client";
import { useLiveValidation, validateRequired } from "@/lib/validation/liveField";

interface LoginFormContentProps {
  onSwitchToSignup?: () => void;
  hideDesktopSwitchLink?: boolean;
}

interface LoginResponse {
  success?: boolean;
  redirectTo?: string | null;
  verificationRequired?: boolean;
  maskedEmail?: string;
  codeSent?: boolean;
  expiresInMinutes?: number;
  resendAfterSeconds?: number;
}

const FIELD =
  "w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E7] rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#111113] placeholder:text-[#8E8E93] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-[#171717] transition-all";

const PRIMARY_BTN =
  "btn-light-sweep w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#171717] hover:bg-[#2A2A2E] active:scale-[0.99] text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-65 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#171717] focus-visible:ring-offset-2";

export function LoginFormContent({ onSwitchToSignup, hideDesktopSwitchLink = false }: LoginFormContentProps) {
  const uid = useId();
  const searchParams = useSearchParams();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [verificationStep, setVerificationStep] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [resendCountdown, setResendCountdown] = useState(0);
  const [infoMsg, setInfoMsg] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const formValues = useMemo(() => ({ identifier, password }), [identifier, password]);
  const formRules = useMemo(
    () => ({
      identifier: (v: string) => validateRequired(v, "Veuillez saisir votre e-mail ou matricule."),
      password: (v: string) => validateRequired(v, "Veuillez saisir votre mot de passe."),
    }),
    []
  );
  const validation = useLiveValidation(formValues, formRules);

  // Message laissé par une coupure d'accès en cours de session (fin d'essai, suspension).
  useEffect(() => {
    try {
      const notice = sessionStorage.getItem(LOGIN_NOTICE_KEY);
      if (notice) {
        setErrorMsg(notice);
        sessionStorage.removeItem(LOGIN_NOTICE_KEY);
      }
    } catch {
      // stockage indisponible
    }
  }, []);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCountdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;
    setIsLoading(true);
    setErrorMsg("");
    setInfoMsg("");

    try {
      const res = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier, password }),
      });

      if (res.verificationRequired) {
        setMaskedEmail(res.maskedEmail ?? "");
        setVerificationCode("");
        setResendCountdown(res.resendAfterSeconds ?? 45);
        setInfoMsg(
          res.codeSent === false
            ? "Un code récent est déjà actif dans votre boîte mail."
            : "Un code de vérification vient d'être envoyé."
        );
        setVerificationStep(true);
        setIsLoading(false);
        return;
      }

      // Navigation complète : garantit le chargement du layout applicatif même depuis /essai.
      window.location.assign(res.redirectTo ?? searchParams.get("redirect") ?? "/");
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Une erreur est survenue.");
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = verificationCode.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg("Veuillez saisir les 6 chiffres du code reçu par e-mail.");
      return;
    }

    setIsLoading(true);
    setErrorMsg("");
    setInfoMsg("");

    try {
      const res = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier, password, verificationCode: cleanCode }),
      });
      window.location.assign(res.redirectTo ?? searchParams.get("redirect") ?? "/");
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Code invalide ou expiré.");
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (isResending || resendCountdown > 0) return;
    setIsResending(true);
    setErrorMsg("");
    setInfoMsg("");

    try {
      const res = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier, password, resendVerification: true }),
      });
      setResendCountdown(res.resendAfterSeconds ?? 45);
      setInfoMsg("Un nouveau code a été envoyé à votre adresse e-mail.");
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Impossible de renvoyer le code.");
    } finally {
      setIsResending(false);
    }
  };

  if (verificationStep) {
    return (
      <form onSubmit={handleVerifyCode} className="space-y-4 animate-in fade-in" noValidate>
        <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E7] flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#171717]/5 flex items-center justify-center flex-shrink-0 text-[#171717]">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="text-xs text-[#55555D] leading-relaxed">
            <p className="font-semibold text-[#111113] mb-0.5">Vérification de votre e-mail administrateur</p>
            <p>
              Saisissez le code à 6 chiffres envoyé à{" "}
              <span className="font-semibold text-[#111113]">{maskedEmail || "votre adresse e-mail"}</span>{" "}
              pour activer votre accès.
            </p>
          </div>
        </div>

        {infoMsg && (
          <div className="p-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-xl" role="status">
            {infoMsg}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200/70 rounded-xl" role="alert">
            {errorMsg}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor={`${uid}-code`} className="text-xs font-medium text-[#111113]">
            Code de vérification
          </label>
          <input
            id={`${uid}-code`}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={verificationCode}
            onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            autoFocus
            className="w-full min-h-[48px] bg-[#FAFAFA] border border-[#E5E5E7] rounded-xl px-4 py-2.5 text-center text-xl font-bold tracking-[0.35em] text-[#111113] placeholder:text-[#C7C7CC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-[#171717] transition-all tabular-nums"
          />
        </div>

        <button type="submit" disabled={isLoading || verificationCode.length !== 6} className={PRIMARY_BTN}>
          {isLoading ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Vérification en cours...</>
          ) : (
            "Vérifier et se connecter"
          )}
        </button>

        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setVerificationStep(false);
              setVerificationCode("");
              setErrorMsg("");
              setInfoMsg("");
            }}
            className="inline-flex items-center gap-1 text-[#6B6B73] hover:text-[#171717] font-medium transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour
          </button>

          <button
            type="button"
            disabled={isResending || resendCountdown > 0}
            onClick={handleResendCode}
            className="inline-flex items-center gap-1.5 font-semibold text-[#171717] hover:underline disabled:opacity-50 disabled:no-underline disabled:pointer-events-none"
          >
            {isResending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {resendCountdown > 0 ? `Renvoyer (${resendCountdown}s)` : "Renvoyer le code"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate data-live-form="true">
      {errorMsg && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200/70 rounded-xl animate-in fade-in slide-in-from-top-2" role="alert">
          {errorMsg}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${uid}-identifier`} className="text-xs font-medium text-[#111113]">
          Email ou matricule
        </label>
        <div className="relative group">
          <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E8E93] group-focus-within:text-[#171717] transition-colors pointer-events-none" />
          <input
            id={`${uid}-identifier`}
            type="text"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              validation.markDirty("identifier");
            }}
            {...validation.inputProps("identifier")}
            autoComplete="username"
            required
            placeholder="Votre e-mail ou matricule"
            className={FIELD}
          />
        </div>
        <FieldError message={validation.getError("identifier")} />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${uid}-password`} className="text-xs font-medium text-[#111113]">
          Mot de passe
        </label>
        <PasswordInput
          id={`${uid}-password`}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            validation.markDirty("password");
          }}
          onBlur={() => validation.markTouched("password")}
          validationState={validation.getState("password")}
          leftIcon={<Lock className="w-4 h-4" />}
          autoComplete="current-password"
          required
          placeholder="Votre mot de passe"
          className="min-h-[44px] text-base sm:text-sm bg-[#FAFAFA] border-[#E5E5E7] rounded-xl py-2.5 text-[#111113] placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-black/10 focus:border-[#171717]"
        />
        <FieldError message={validation.getError("password")} />
      </div>

      <button type="submit" disabled={isLoading} className={`mt-2 ${PRIMARY_BTN}`}>
        {isLoading ? (
          <><Loader2 className="w-4 h-4 animate-spin" /> Connexion en cours...</>
        ) : (
          "Se connecter"
        )}
      </button>

      <p className={`text-center text-sm text-[#6B6B73] pt-2 ${hideDesktopSwitchLink ? "md:hidden" : ""}`}>
        Pas encore de compte ?{" "}
        <a
          href="/essai"
          onClick={(e) => {
            if (onSwitchToSignup && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
              e.preventDefault();
              onSwitchToSignup();
            }
          }}
          className="font-semibold text-[#171717] hover:underline"
        >
          Créer un compte
        </a>
      </p>
    </form>
  );
}

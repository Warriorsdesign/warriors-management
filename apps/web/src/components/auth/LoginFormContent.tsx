"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { IdCard, Loader2, Lock } from "lucide-react";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-feedback";
import { apiFetch, ApiClientError, LOGIN_NOTICE_KEY } from "@/lib/api/client";
import { useLiveValidation, validateRequired } from "@/lib/validation/liveField";

interface LoginFormContentProps {
  onSwitchToSignup?: () => void;
  hideDesktopSwitchLink?: boolean;
}

const FIELD =
  "w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E7] rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#111113] placeholder:text-[#8E8E93] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-[#171717] transition-all";

const PRIMARY_BTN =
  "w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#171717] hover:bg-[#2A2A2E] active:scale-[0.99] text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-65 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#171717] focus-visible:ring-offset-2";

export function LoginFormContent({ onSwitchToSignup, hideDesktopSwitchLink = false }: LoginFormContentProps) {
  const uid = useId();
  const searchParams = useSearchParams();

  const [matricule, setMatricule] = useState("");
  const [password, setPassword] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const formValues = useMemo(() => ({ matricule, password }), [matricule, password]);
  const formRules = useMemo(
    () => ({
      matricule: (v: string) => validateRequired(v, "Veuillez saisir votre matricule."),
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;
    setIsLoading(true);
    setErrorMsg("");

    try {
      const { redirectTo } = await apiFetch<{ redirectTo?: string | null }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ matricule, password }),
      });
      // Navigation complète : garantit le chargement du layout applicatif même depuis /essai.
      window.location.assign(redirectTo ?? searchParams.get("redirect") ?? "/");
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Une erreur est survenue.");
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate data-live-form="true">
      {errorMsg && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200/70 rounded-xl animate-in fade-in slide-in-from-top-2" role="alert">
          {errorMsg}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${uid}-matricule`} className="text-xs font-medium text-[#111113]">
          Matricule
        </label>
        <div className="relative group">
          <IdCard className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E8E93] group-focus-within:text-[#171717] transition-colors pointer-events-none" />
          <input
            id={`${uid}-matricule`}
            type="text"
            value={matricule}
            onChange={(e) => {
              setMatricule(e.target.value.toUpperCase());
              validation.markDirty("matricule");
            }}
            {...validation.inputProps("matricule")}
            autoComplete="username"
            required
            placeholder="Votre matricule"
            className={FIELD}
          />
        </div>
        <FieldError message={validation.getError("matricule")} />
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

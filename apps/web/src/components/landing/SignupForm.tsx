"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, IdCard, Loader2, MailCheck } from "lucide-react";
import { apiFetch, ApiClientError } from "@/lib/api/client";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-feedback";
import {
  useLiveValidation,
  validateEmail,
  validateMinLength,
  validatePhoneDigits,
  validateRequired,
} from "@/lib/validation/liveField";

interface RequestCodeResult {
  sent: true;
  expiresInMinutes: number;
  resendAfterSeconds: number;
}

interface SignupResult {
  matricule: string;
  redirectTo: string;
}

const FIELD = "w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all";

export function SignupForm() {
  const [step, setStep] = useState<"form" | "verify">("form");
  const [form, setForm] = useState({
    organizationName: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    acceptTerms: false,
    website: "", // champ piège (invisible)
  });
  const [verificationCode, setVerificationCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<SignupResult | null>(null);

  const formRules = useMemo(
    () => ({
      organizationName: (v: string) =>
        validateMinLength(v, 2, {
          requiredMessage: "Veuillez renseigner le nom de votre établissement.",
          minMessage: "Au moins 2 caractères requis.",
        }),
      firstName: (v: string) => validateRequired(v, "Le prénom est requis."),
      lastName: (v: string) => validateRequired(v, "Le nom est requis."),
      email: (v: string) => validateEmail(v),
      phone: (v: string) => validatePhoneDigits(v),
      password: (v: string) =>
        validateMinLength(v, 8, {
          requiredMessage: "Le mot de passe est requis.",
          minMessage: "8 caractères minimum.",
        }),
      acceptTerms: (v: boolean) =>
        v ? "" : "Veuillez accepter les conditions d'utilisation et la politique de confidentialité.",
    }),
    []
  );

  const formValidation = useLiveValidation(form, formRules);

  const otpValues = useMemo(() => ({ verificationCode }), [verificationCode]);
  const otpRules = useMemo(
    () => ({
      verificationCode: (v: string) =>
        /^\d{6}$/.test(v) ? "" : "Veuillez saisir le code à 6 chiffres reçu par e-mail.",
    }),
    []
  );
  const otpValidation = useLiveValidation(otpValues, otpRules);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const isCheckbox = e.target.type === "checkbox";
    const value = isCheckbox ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (isCheckbox) formValidation.markChanged(key);
    else formValidation.markDirty(key);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 15);
    setForm((f) => ({ ...f, phone: digitsOnly }));
    formValidation.markDirty("phone");
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 6);
    setVerificationCode(digitsOnly);
    otpValidation.markDirty("verificationCode");
  };

  const requestCode = async () => {
    const res = await apiFetch<RequestCodeResult>("/api/public/signup/request-code", {
      method: "POST",
      body: JSON.stringify(form),
    });
    setCooldown(res.resendAfterSeconds);
  };

  const handleRequestCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!formValidation.validateAll()) return;
    setIsSubmitting(true);
    try {
      await requestCode();
      setVerificationCode("");
      otpValidation.reset();
      setStep("verify");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Une erreur est survenue. Réessayez.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (cooldown > 0 || isResending) return;
    setError("");
    setNotice("");
    setIsResending(true);
    try {
      await requestCode();
      setNotice("Un nouveau code vient d’être envoyé.");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Impossible de renvoyer le code.");
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!otpValidation.validateAll()) return;
    setIsSubmitting(true);
    try {
      setResult(
        await apiFetch<SignupResult>("/api/public/signup", {
          method: "POST",
          body: JSON.stringify({ ...form, verificationCode }),
        })
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Une erreur est survenue. Réessayez.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="text-center">
        <CheckCircle2 className="w-12 h-12 text-[var(--lp-accent)] mx-auto" />
        <h2 className="mt-4 text-2xl font-bold text-foreground">Votre espace est prêt</h2>
        <p className="mt-2 text-muted-foreground">Votre espace est actif. Vous pouvez commencer dès maintenant.</p>
        <div className="mt-6 rounded-xl border-2 border-dashed border-foreground/30 bg-secondary/40 p-5">
          <p className="text-sm text-muted-foreground flex items-center justify-center gap-2"><IdCard className="w-4 h-4" /> Votre matricule de connexion</p>
          <p className="mt-1 text-3xl font-bold tracking-wider text-foreground" data-testid="signup-matricule">{result.matricule}</p>
          <p className="mt-2 text-xs text-muted-foreground">Notez-le : c’est lui, avec votre mot de passe, qui vous permettra de vous reconnecter.</p>
        </div>
        <button
          // Navigation complète : l'assistant appartient à l'application (autre mise en page racine).
          onClick={() => window.location.assign(result.redirectTo)}
          className="mt-6 w-full lp-btn lp-btn--primary lp-btn--plain"
        >
          Configurer mon établissement <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (step === "verify") {
    return (
      <form onSubmit={handleVerifySubmit} className="space-y-5" noValidate data-live-form="true">
        <div className="text-center">
          <MailCheck className="w-11 h-11 text-[var(--lp-accent)] mx-auto" />
          <h2 className="mt-3 text-xl font-bold text-foreground">Vérifiez votre adresse e-mail</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Nous avons envoyé un code à 6 chiffres à <strong className="text-foreground">{form.email}</strong>.
          </p>
        </div>

        {error && <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg" role="alert">{error}</div>}
        {notice && <div className="p-3 text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg" role="status">{notice}</div>}

        <div className="space-y-1.5">
          <label htmlFor="verificationCode" className="text-sm font-medium text-foreground block text-center">
            Code de vérification
          </label>
          <input
            id="verificationCode"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={verificationCode}
            onChange={handleCodeChange}
            {...otpValidation.inputProps("verificationCode")}
            placeholder="000000"
            className={`${FIELD} tracking-[0.35em] text-center text-2xl font-bold tabular-nums`}
            required
            autoFocus
          />
          <FieldError message={otpValidation.getError("verificationCode")} className="justify-center" />
          <p className="text-xs text-muted-foreground text-center">Pensez à vérifier vos courriers indésirables (spam).</p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || verificationCode.length !== 6}
          className="w-full lp-btn lp-btn--primary lp-btn--plain disabled:opacity-70"
        >
          {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Vérification...</> : "Confirmer et créer mon espace"}
        </button>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 text-sm">
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setStep("form");
            }}
            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Modifier mes informations
          </button>
          <button
            type="button"
            disabled={cooldown > 0 || isResending}
            onClick={handleResendCode}
            className="font-medium text-foreground hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
          >
            {isResending ? "Envoi..." : cooldown > 0 ? `Renvoyer le code (${cooldown}s)` : "Renvoyer le code"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleRequestCodeSubmit} className="space-y-4" noValidate data-live-form="true">
      {error && <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg" role="alert">{error}</div>}

      <div className="space-y-1.5">
        <label htmlFor="organizationName" className="text-sm font-medium text-foreground">Nom de votre établissement</label>
        <input id="organizationName" className={FIELD} value={form.organizationName} onChange={set("organizationName")} {...formValidation.inputProps("organizationName")} placeholder="Ex : Institut Excellence Douala" required />
        <FieldError message={formValidation.getError("organizationName")} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="firstName" className="text-sm font-medium text-foreground">Prénom</label>
          <input id="firstName" className={FIELD} value={form.firstName} onChange={set("firstName")} {...formValidation.inputProps("firstName")} autoComplete="given-name" required />
          <FieldError message={formValidation.getError("firstName")} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="lastName" className="text-sm font-medium text-foreground">Nom</label>
          <input id="lastName" className={FIELD} value={form.lastName} onChange={set("lastName")} {...formValidation.inputProps("lastName")} autoComplete="family-name" required />
          <FieldError message={formValidation.getError("lastName")} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium text-foreground">Email</label>
          <input id="email" type="email" className={FIELD} value={form.email} onChange={set("email")} {...formValidation.inputProps("email")} autoComplete="email" required />
          <FieldError message={formValidation.getError("email")} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="phone" className="text-sm font-medium text-foreground">Téléphone</label>
          <input
            id="phone"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={15}
            className={FIELD}
            value={form.phone}
            onChange={handlePhoneChange}
            {...formValidation.inputProps("phone")}
            placeholder="Ex : 693820914"
            autoComplete="tel"
            required
          />
          <FieldError message={formValidation.getError("phone")} />
          {!formValidation.getError("phone") && <p className="text-xs text-muted-foreground">Chiffres uniquement (8 à 15 chiffres).</p>}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium text-foreground">Mot de passe</label>
        <PasswordInput
          id="password"
          className="py-2.5 rounded-lg"
          value={form.password}
          onChange={set("password")}
          onBlur={() => formValidation.markTouched("password")}
          validationState={formValidation.getState("password")}
          autoComplete="new-password"
          required
        />
        <FieldError message={formValidation.getError("password")} />
        {!formValidation.getError("password") && <p className="text-xs text-muted-foreground">8 caractères minimum.</p>}
      </div>

      {/* Champ piège : invisible pour les personnes, rempli par les robots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label htmlFor="website">Site web</label>
        <input id="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
      </div>

      <div className="space-y-1">
        <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
          <input type="checkbox" data-live-managed="true" className="mt-0.5 w-4 h-4 rounded border-border" checked={form.acceptTerms} onChange={set("acceptTerms")} />
          <span>
            J’accepte les{" "}
            <a href="/informations-legales#conditions" target="_blank" className="text-foreground underline">conditions d’utilisation</a>
            {" "}et la{" "}
            <a href="/informations-legales#confidentialite" target="_blank" className="text-foreground underline">politique de confidentialité</a>.
          </span>
        </label>
        <FieldError message={formValidation.getError("acceptTerms")} />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full lp-btn lp-btn--primary lp-btn--plain disabled:opacity-70"
      >
        {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Envoi du code...</> : "Créer mon espace"}
      </button>

      <p className="text-center text-sm text-muted-foreground">
        Déjà un compte ? <a href="/login" className="font-semibold text-foreground hover:underline">Se connecter</a>
      </p>
    </form>
  );
}

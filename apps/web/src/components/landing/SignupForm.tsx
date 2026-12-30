"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, IdCard, Loader2, MailCheck } from "lucide-react";
import { apiFetch, ApiClientError } from "@/lib/api/client";
import { CountryFlag } from "@/components/ui/country-flag";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-feedback";
import {
  dataValidationAttr,
  useLiveValidation,
  validateEmail,
  validateMinLength,
  validateRequired,
} from "@/lib/validation/liveField";
import {
  COUNTRY_PHONE_CONFIGS,
  formatLocalPhone,
  getCountryPhoneConfig,
  normalizeLocalPhoneDigits,
  validateCountryPhone,
  type CountryPhoneConfig,
} from "@/lib/validation/phoneCountries";

interface SignupFormProps {
  onSwitchToLogin?: () => void;
  hideDesktopSwitchLink?: boolean;
}

interface RequestCodeResult {
  sent: true;
  expiresInMinutes: number;
  resendAfterSeconds: number;
}

interface SignupResult {
  matricule: string;
  redirectTo: string;
}

const FIELD =
  "w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E7] rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-[#111113] placeholder:text-[#8E8E93] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-[#171717] transition-all";

const PRIMARY_BTN =
  "btn-light-sweep w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#171717] hover:bg-[#2A2A2E] active:scale-[0.99] text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-65 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#171717] focus-visible:ring-offset-2";

export function SignupForm({ onSwitchToLogin, hideDesktopSwitchLink = false }: SignupFormProps) {
  const uid = useId();
  const [step, setStep] = useState<"form" | "verify">("form");
  const [dialCode, setDialCode] = useState("237");
  const [localPhone, setLocalPhone] = useState("");
  const [isDialOpen, setIsDialOpen] = useState(false);
  const dialPickerRef = useRef<HTMLDivElement>(null);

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

  const selectedCountry = useMemo(
    () => getCountryPhoneConfig(dialCode),
    [dialCode]
  );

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
      phone: (v: string) => validateCountryPhone(localPhone, v, selectedCountry),
      password: (v: string) =>
        validateMinLength(v, 8, {
          requiredMessage: "Le mot de passe est requis.",
          minMessage: "8 caractères minimum.",
        }),
      acceptTerms: (v: boolean) =>
        v ? "" : "Veuillez accepter les conditions d'utilisation et la politique de confidentialité.",
    }),
    [localPhone, selectedCountry]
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

  useEffect(() => {
    if (!isDialOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!dialPickerRef.current?.contains(event.target as Node)) {
        setIsDialOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsDialOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isDialOpen]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const isCheckbox = e.target.type === "checkbox";
    const value = isCheckbox ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (isCheckbox) formValidation.markChanged(key);
    else formValidation.markDirty(key);
  };

  const applyPhoneParts = (country: CountryPhoneConfig, rawInput: string) => {
    const trimmedLocal = normalizeLocalPhoneDigits(rawInput, country);
    setDialCode(country.dial);
    setLocalPhone(trimmedLocal);
    setForm((f) => ({ ...f, phone: trimmedLocal ? `${country.dial}${trimmedLocal}` : "" }));
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyPhoneParts(selectedCountry, e.target.value);
    formValidation.markDirty("phone");
  };

  const handleSelectDialCode = (option: CountryPhoneConfig) => {
    applyPhoneParts(option, localPhone);
    setIsDialOpen(false);
    if (localPhone) formValidation.markDirty("phone");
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
      setNotice("Un nouveau code vient d'être envoyé.");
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
      <div className="text-center py-2">
        <div className="w-14 h-14 rounded-2xl bg-[#F4F4F5] text-[#171717] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-emerald-600" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-[#111113]">Votre espace est prêt</h2>
        <p className="mt-1.5 text-sm text-[#6B6B73]">Votre espace est actif. Vous pouvez commencer dès maintenant.</p>
        <div className="mt-6 rounded-2xl border-2 border-dashed border-[#D4D4D8] bg-[#F4F4F5]/70 p-5">
          <p className="text-xs font-medium text-[#6B6B73] flex items-center justify-center gap-2">
            <IdCard className="w-4 h-4 text-[#171717]" /> Votre matricule de connexion
          </p>
          <p className="mt-1.5 text-3xl font-bold tracking-wider text-[#111113]" data-testid="signup-matricule">
            {result.matricule}
          </p>
          <p className="mt-2 text-xs text-[#6B6B73]">
            Notez-le : c&apos;est lui, avec votre mot de passe, qui vous permettra de vous reconnecter.
          </p>
        </div>
        <button
          // Navigation complète : l'assistant appartient à l'application (autre mise en page racine).
          onClick={() => window.location.assign(result.redirectTo)}
          className={`mt-6 ${PRIMARY_BTN}`}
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
          <div className="w-12 h-12 rounded-2xl bg-[#F4F4F5] text-[#171717] flex items-center justify-center mx-auto">
            <MailCheck className="w-6 h-6" />
          </div>
          <h2 className="mt-3 text-lg font-bold text-[#111113]">Vérifiez votre adresse e-mail</h2>
          <p className="mt-1 text-sm text-[#6B6B73]">
            Nous avons envoyé un code à 6 chiffres à <strong className="text-[#111113]">{form.email}</strong>.
          </p>
        </div>

        {error && (
          <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200/70 rounded-xl" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-xl" role="status">
            {notice}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor={`${uid}-verificationCode`} className="text-sm font-medium text-[#111113] block text-center">
            Code de vérification
          </label>
          <input
            id={`${uid}-verificationCode`}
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
          <p className="text-xs text-[#6B6B73] text-center">Pensez à vérifier vos courriers indésirables (spam).</p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || verificationCode.length !== 6}
          className={PRIMARY_BTN}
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
            className="inline-flex items-center gap-1.5 text-[#6B6B73] hover:text-[#111113] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Modifier mes informations
          </button>
          <button
            type="button"
            disabled={cooldown > 0 || isResending}
            onClick={handleResendCode}
            className="font-semibold text-[#171717] hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
          >
            {isResending ? "Envoi..." : cooldown > 0 ? `Renvoyer le code (${cooldown}s)` : "Renvoyer le code"}
          </button>
        </div>
      </form>
    );
  }

  const phoneState = formValidation.getState("phone");

  return (
    <form onSubmit={handleRequestCodeSubmit} className="space-y-3.5" noValidate data-live-form="true">
      {error && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200/70 rounded-xl" role="alert">
          {error}
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor={`${uid}-organizationName`} className="text-xs font-medium text-[#111113]">
          Nom de votre établissement
        </label>
        <input
          id={`${uid}-organizationName`}
          className={FIELD}
          value={form.organizationName}
          onChange={set("organizationName")}
          {...formValidation.inputProps("organizationName")}
          placeholder="Nom de votre établissement"
          required
        />
        <FieldError message={formValidation.getError("organizationName")} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor={`${uid}-firstName`} className="text-xs font-medium text-[#111113]">
            Prénom
          </label>
          <input
            id={`${uid}-firstName`}
            className={FIELD}
            value={form.firstName}
            onChange={set("firstName")}
            {...formValidation.inputProps("firstName")}
            placeholder="Votre prénom"
            autoComplete="given-name"
            required
          />
          <FieldError message={formValidation.getError("firstName")} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${uid}-lastName`} className="text-xs font-medium text-[#111113]">
            Nom
          </label>
          <input
            id={`${uid}-lastName`}
            className={FIELD}
            value={form.lastName}
            onChange={set("lastName")}
            {...formValidation.inputProps("lastName")}
            placeholder="Votre nom"
            autoComplete="family-name"
            required
          />
          <FieldError message={formValidation.getError("lastName")} />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${uid}-email`} className="text-xs font-medium text-[#111113]">
          Email
        </label>
        <input
          id={`${uid}-email`}
          type="email"
          className={FIELD}
          value={form.email}
          onChange={set("email")}
          {...formValidation.inputProps("email")}
          placeholder="Votre adresse e-mail"
          autoComplete="email"
          required
        />
        <FieldError message={formValidation.getError("email")} />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${uid}-phone`} className="text-xs font-medium text-[#111113]">
          Téléphone
        </label>
        <div ref={dialPickerRef} className="relative flex items-stretch">
          <button
            type="button"
            onClick={() => setIsDialOpen((open) => !open)}
            aria-haspopup="listbox"
            aria-expanded={isDialOpen}
            aria-label={`Indicatif pays : ${selectedCountry.name} +${selectedCountry.dial}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-l-xl border border-r-0 border-[#E5E5E7] bg-[#F4F4F5] hover:bg-[#EAEAEF] text-sm font-medium text-[#111113] transition-colors flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/15 focus-visible:z-10"
          >
            <CountryFlag iso={selectedCountry.iso} />
            <span className="tabular-nums text-xs sm:text-sm">+{selectedCountry.dial}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B6B73]" />
          </button>

          <input
            id={`${uid}-phone`}
            type="tel"
            inputMode="numeric"
            data-live-managed="true"
            data-validation={dataValidationAttr(phoneState)}
            aria-invalid={phoneState === "invalid" ? true : undefined}
            onBlur={() => formValidation.markTouched("phone")}
            className={`${FIELD} rounded-l-none flex-1 min-w-0 tabular-nums`}
            value={formatLocalPhone(localPhone, selectedCountry)}
            onChange={handlePhoneChange}
            placeholder={selectedCountry.placeholder}
            autoComplete="tel-national"
            required
          />

          {isDialOpen && (
            <ul
              role="listbox"
              aria-label="Choisir un indicatif pays"
              className="absolute left-0 top-full mt-1.5 z-40 w-64 max-h-44 overflow-y-auto rounded-xl border border-[#E5E5E7] bg-white p-1.5 shadow-xl"
            >
              {COUNTRY_PHONE_CONFIGS.map((country) => {
                const active = country.dial === dialCode;
                return (
                  <li key={country.iso} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => handleSelectDialCode(country)}
                      className={[
                        "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors text-left",
                        active
                          ? "bg-[#F4F4F5] text-[#171717] font-semibold"
                          : "text-[#111113] hover:bg-[#F7F7F8]",
                      ].join(" ")}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <CountryFlag iso={country.iso} />
                        <span className="truncate">{country.name}</span>
                      </span>
                      <span className="flex items-center gap-1.5 flex-shrink-0 tabular-nums text-xs text-[#6B6B73]">
                        +{country.dial}
                        {active && <Check className="w-3.5 h-3.5 text-[#171717]" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <FieldError message={formValidation.getError("phone")} />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${uid}-password`} className="text-xs font-medium text-[#111113]">
          Mot de passe
        </label>
        <PasswordInput
          id={`${uid}-password`}
          className="min-h-[44px] text-base sm:text-sm bg-[#FAFAFA] border-[#E5E5E7] rounded-xl py-2.5 px-3.5 text-[#111113] placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-black/10 focus:border-[#171717]"
          value={form.password}
          onChange={set("password")}
          onBlur={() => formValidation.markTouched("password")}
          validationState={formValidation.getState("password")}
          placeholder="8 caractères minimum"
          autoComplete="new-password"
          required
        />
        <FieldError message={formValidation.getError("password")} />
      </div>

      {/* Champ piège : invisible pour les personnes, rempli par les robots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label htmlFor={`${uid}-website`}>Site web</label>
        <input id={`${uid}-website`} tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
      </div>

      <div className="space-y-1 pt-0.5">
        <label className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#6B6B73] leading-relaxed cursor-pointer">
          <input
            type="checkbox"
            data-live-managed="true"
            className="mt-0.5 w-4 h-4 rounded border-[#D4D4D8] accent-[#171717] flex-shrink-0"
            checked={form.acceptTerms}
            onChange={set("acceptTerms")}
          />
          <span>
            J&apos;accepte les{" "}
            <a href="/informations-legales#conditions" target="_blank" className="text-[#111113] font-medium underline hover:opacity-80">
              conditions d&apos;utilisation
            </a>{" "}
            et la{" "}
            <a href="/informations-legales#confidentialite" target="_blank" className="text-[#111113] font-medium underline hover:opacity-80">
              politique de confidentialité
            </a>.
          </span>
        </label>
        <FieldError message={formValidation.getError("acceptTerms")} />
      </div>

      <button type="submit" disabled={isSubmitting} className={PRIMARY_BTN}>
        {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Envoi du code...</> : "Créer mon espace"}
      </button>

      <p className={`text-center text-sm text-[#6B6B73] pt-1 ${hideDesktopSwitchLink ? "md:hidden" : ""}`}>
        Déjà un compte ?{" "}
        <a
          href="/login"
          onClick={(e) => {
            if (onSwitchToLogin && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
              e.preventDefault();
              onSwitchToLogin();
            }
          }}
          className="font-semibold text-[#171717] hover:underline"
        >
          Se connecter
        </a>
      </p>
    </form>
  );
}

"use client"
import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Lock, IdCard, Loader2, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PasswordInput } from "@/components/ui/password-input";
import { FieldError } from "@/components/ui/field-feedback";
import { apiFetch, ApiClientError, LOGIN_NOTICE_KEY } from "@/lib/api/client";
import { useLiveValidation, validateRequired } from "@/lib/validation/liveField";

function LoginForm() {
  const router = useRouter();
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
      // Priorité : changement du mot de passe provisoire, puis assistant de configuration,
      // puis la page demandée avant la connexion.
      router.push(redirectTo ?? searchParams.get("redirect") ?? "/");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : "Une erreur est survenue.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F4F4] flex flex-col items-center justify-center p-4 overflow-hidden relative">

      {/* Decorative Background Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary-soft rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-primary-soft rounded-full blur-3xl pointer-events-none" />

      <div className="mb-8 text-center z-10 transition-all duration-500 transform">
        <div className="w-16 h-16 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg hover:scale-105 transition-transform">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Warriors Management</h1>
        <p className="text-muted-foreground mt-2">
          Connectez-vous pour accéder à votre espace
        </p>
      </div>

      <Card className="w-full max-w-md p-8 bg-card border border-border shadow-xl z-10 relative overflow-hidden">
        <form onSubmit={handleSubmit} className="flex flex-col justify-center space-y-5" noValidate data-live-form="true">
          {errorMsg && (
            <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-md animate-in fade-in slide-in-from-top-2">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Matricule</label>
            <div className="relative group">
              <IdCard className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <input
                type="text"
                value={matricule}
                onChange={e => {
                  setMatricule(e.target.value.toUpperCase());
                  validation.markDirty("matricule");
                }}
                {...validation.inputProps("matricule")}
                required
                placeholder="Entrer votre matricule"
                className="w-full pl-9 pr-3 py-2 border border-border rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all bg-background"
              />
            </div>
            <FieldError message={validation.getError("matricule")} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-foreground">Mot de passe</label>
            </div>
            <PasswordInput
              value={password}
              onChange={e => {
                setPassword(e.target.value);
                validation.markDirty("password");
              }}
              onBlur={() => validation.markTouched("password")}
              validationState={validation.getState("password")}
              leftIcon={<Lock className="w-4 h-4" />}
              required
              placeholder="••••••••"
              className="py-2"
            />
            <FieldError message={validation.getError("password")} />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-70 disabled:pointer-events-none transition-all flex items-center justify-center gap-2 mt-2 shadow-md hover:shadow-lg"
          >
            {isLoading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Connexion en cours...</>
            ) : ("Se connecter")}
          </button>
        </form>
      </Card>

      <p className="mt-6 text-sm text-muted-foreground text-center z-10">
        Pas encore de compte ?{" "}
        <a href="/essai" className="font-semibold text-foreground hover:underline">Essayer gratuitement</a>
      </p>
      {/* <a> et non <Link> : le site public a sa propre mise en page racine (voir app/layout.tsx). */}
      <a href="/" className="mt-2 text-xs text-muted-foreground hover:text-foreground z-10">Retour au site</a>

      <p className="mt-8 text-sm text-muted-foreground text-center z-10">
        &copy; {new Date().getFullYear()} Warriors Management. Tous droits réservés.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

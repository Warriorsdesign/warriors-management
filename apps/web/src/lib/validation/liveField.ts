"use client";

import { useCallback, useState } from "react";

export type FieldValidationState = "idle" | "valid" | "invalid";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_DIGITS_REGEX = /^\d{8,15}$/;

export function hasFieldValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return !Number.isNaN(value);
  if (typeof value === "boolean") return value;
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export function validateRequired(
  value: string,
  message = "Ce champ est requis."
): string {
  return value.trim().length > 0 ? "" : message;
}

export function validateMinLength(
  value: string,
  min: number,
  opts?: { requiredMessage?: string; minMessage?: string }
): string {
  const trimmed = value.trim();
  if (!trimmed) return opts?.requiredMessage ?? "Ce champ est requis.";
  if (trimmed.length < min) {
    return opts?.minMessage ?? `Au moins ${min} caractères requis.`;
  }
  return "";
}

export function validateEmail(
  value: string,
  opts?: { required?: boolean; requiredMessage?: string; invalidMessage?: string }
): string {
  const trimmed = value.trim();
  const required = opts?.required ?? true;
  if (!trimmed) {
    return required ? (opts?.requiredMessage ?? "L'adresse e-mail est requise.") : "";
  }
  return EMAIL_REGEX.test(trimmed)
    ? ""
    : (opts?.invalidMessage ?? "Adresse e-mail invalide.");
}

export function validatePhoneDigits(
  value: string,
  opts?: { required?: boolean; requiredMessage?: string; invalidMessage?: string }
): string {
  const trimmed = value.trim();
  const required = opts?.required ?? true;
  if (!trimmed) {
    return required ? (opts?.requiredMessage ?? "Le numéro de téléphone est requis.") : "";
  }
  return PHONE_DIGITS_REGEX.test(trimmed)
    ? ""
    : (opts?.invalidMessage ?? "Chiffres uniquement (8 à 15 chiffres).");
}

export function validateContact(
  value: string,
  opts?: { required?: boolean; requiredMessage?: string; invalidMessage?: string }
): string {
  const trimmed = value.trim();
  const required = opts?.required ?? true;
  if (!trimmed) {
    return required ? (opts?.requiredMessage ?? "Le contact est requis.") : "";
  }
  const normalized = trimmed.replace(/[\s\-().]/g, "").replace(/^\+/, "");
  return PHONE_DIGITS_REGEX.test(normalized)
    ? ""
    : (opts?.invalidMessage ?? "Numéro invalide (8 à 15 chiffres).");
}

export function validatePositiveInt(
  value: string,
  opts?: { requiredMessage?: string; invalidMessage?: string }
): string {
  const trimmed = value.trim();
  if (!trimmed) return opts?.requiredMessage ?? "Ce champ est requis.";
  if (!/^\d+$/.test(trimmed)) {
    return opts?.invalidMessage ?? "Veuillez saisir un entier positif.";
  }
  const num = parseInt(trimmed, 10);
  if (Number.isNaN(num) || num < 1) {
    return opts?.invalidMessage ?? "La valeur doit être supérieure ou égale à 1.";
  }
  return "";
}

export function validateNonNegativeNumber(
  value: string,
  opts?: {
    required?: boolean;
    max?: number;
    integer?: boolean;
    requiredMessage?: string;
    invalidMessage?: string;
    maxMessage?: string;
  }
): string {
  const trimmed = value.replace(/\s/g, "");
  const required = opts?.required ?? true;
  if (!trimmed) {
    return required ? (opts?.requiredMessage ?? "Ce champ est requis.") : "";
  }
  if (opts?.integer && !/^\d+$/.test(trimmed)) {
    return opts?.invalidMessage ?? "Veuillez saisir un nombre entier positif ou nul.";
  }
  const num = Number(trimmed);
  if (Number.isNaN(num) || num < 0) {
    return opts?.invalidMessage ?? "Veuillez saisir un montant valide (≥ 0).";
  }
  if (opts?.max !== undefined && num > opts.max) {
    return opts?.maxMessage ?? `La valeur ne peut pas dépasser ${opts.max}.`;
  }
  return "";
}

export function validatePositiveNumber(
  value: string,
  opts?: {
    max?: number;
    requiredMessage?: string;
    invalidMessage?: string;
    maxMessage?: string;
  }
): string {
  const trimmed = value.replace(/\s/g, "");
  if (!trimmed) return opts?.requiredMessage ?? "Ce champ est requis.";
  const num = Number(trimmed);
  if (Number.isNaN(num) || num <= 0) {
    return opts?.invalidMessage ?? "Veuillez saisir un montant strictement positif.";
  }
  if (opts?.max !== undefined && num > opts.max) {
    return opts?.maxMessage ?? `La valeur ne peut pas dépasser ${opts.max}.`;
  }
  return "";
}

export function validateDateRange(
  start?: Date,
  end?: Date,
  message = "La date de fin doit suivre la date de début."
): string {
  if (!start || !end) return "";
  return end.getTime() < start.getTime() ? message : "";
}

export function fieldStateClass(state: FieldValidationState): string {
  if (state === "invalid") {
    return "border-red-500 bg-red-50/40 focus:border-red-500 focus:ring-red-500/25";
  }
  if (state === "valid") {
    return "border-emerald-500 bg-emerald-50/30 focus:border-emerald-500 focus:ring-emerald-500/25";
  }
  return "border-border focus:border-primary focus:ring-primary";
}

export function dataValidationAttr(
  state?: FieldValidationState
): "valid" | "invalid" | undefined {
  if (!state || state === "idle") return undefined;
  return state;
}

export type FieldRule<T extends Record<string, unknown>, K extends keyof T> = (
  value: T[K],
  all: T
) => string;

export type ValidationRules<T extends Record<string, unknown>> = Partial<{
  [K in keyof T]: FieldRule<T, K>;
}>;

export function useLiveValidation<T extends Record<string, unknown>>(
  values: T,
  rules: ValidationRules<T>,
  options?: { optionalFields?: readonly (keyof T)[] }
) {
  const [dirty, setDirty] = useState<Partial<Record<keyof T, boolean>>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);

  const optionalFields = options?.optionalFields;

  const evaluate = useCallback(
    (key: keyof T): { state: FieldValidationState; error: string } => {
      const rule = rules[key];
      if (!rule) return { state: "idle", error: "" };

      const rawError = rule(values[key], values);
      const filled = hasFieldValue(values[key]);
      const isOptional = optionalFields?.includes(key) ?? false;

      if (!rawError) {
        if (!filled && isOptional) {
          return { state: "idle", error: "" };
        }
        if (filled && (dirty[key] || touched[key] || submitted)) {
          return { state: "valid", error: "" };
        }
        return { state: "idle", error: "" };
      }

      if (touched[key] || submitted) {
        return { state: "invalid", error: rawError };
      }
      return { state: "idle", error: "" };
    },
    [rules, values, optionalFields, dirty, touched, submitted]
  );

  const getState = useCallback(
    (key: keyof T): FieldValidationState => evaluate(key).state,
    [evaluate]
  );

  const getError = useCallback(
    (key: keyof T): string => evaluate(key).error,
    [evaluate]
  );

  const markDirty = useCallback((key: keyof T) => {
    setDirty((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const markTouched = useCallback((key: keyof T) => {
    setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const markChanged = useCallback((key: keyof T) => {
    setDirty((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const validateAll = useCallback((): boolean => {
    setSubmitted(true);
    for (const key of Object.keys(rules) as (keyof T)[]) {
      const rule = rules[key];
      if (rule && rule(values[key], values)) {
        return false;
      }
    }
    return true;
  }, [rules, values]);

  const reset = useCallback(() => {
    setDirty({});
    setTouched({});
    setSubmitted(false);
  }, []);

  const inputProps = useCallback(
    (key: keyof T) => {
      const state = evaluate(key).state;
      return {
        "data-live-managed": "true" as const,
        "data-validation": dataValidationAttr(state),
        "aria-invalid": state === "invalid" ? (true as const) : undefined,
        onBlur: () => markTouched(key),
      };
    },
    [evaluate, markTouched]
  );

  return {
    getState,
    getError,
    markDirty,
    markTouched,
    markChanged,
    validateAll,
    reset,
    inputProps,
    submitted,
  };
}

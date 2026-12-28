"use client";

import React, { useEffect, useState } from "react";
import { EMAIL_REGEX } from "@/lib/validation/liveField";

type FieldControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

interface TrackedState {
  dirty: boolean;
  touched: boolean;
}

const SKIP_TYPES = new Set([
  "hidden",
  "checkbox",
  "radio",
  "file",
  "search",
  "submit",
  "button",
  "reset",
  "range",
  "color",
]);

function isManagedElement(target: EventTarget | null): target is FieldControl {
  if (!target || !(target instanceof HTMLElement)) return false;
  if (
    !(target instanceof HTMLInputElement) &&
    !(target instanceof HTMLTextAreaElement) &&
    !(target instanceof HTMLSelectElement)
  ) {
    return false;
  }
  if (!target.closest("form")) return false;
  if (target.dataset.liveManaged === "true") return false;
  if (target.closest('[data-live-form="true"]')) return false;
  if (target.disabled || target.tabIndex === -1) return false;
  if (target instanceof HTMLInputElement) {
    if (target.readOnly) return false;
    if (SKIP_TYPES.has(target.type.toLowerCase())) return false;
  }
  if (target instanceof HTMLTextAreaElement && target.readOnly) return false;
  return true;
}

function isControlValid(el: FieldControl): boolean {
  const val = el.value.trim();
  if (el instanceof HTMLInputElement && el.type.toLowerCase() === "email" && val.length > 0) {
    if (!EMAIL_REGEX.test(val)) return false;
  }
  return el.checkValidity();
}

function applyState(el: FieldControl, state: TrackedState) {
  const val = el.value.trim();
  const valid = isControlValid(el);

  if (!valid) {
    if (state.touched) {
      el.setAttribute("data-validation", "invalid");
      el.setAttribute("aria-invalid", "true");
    } else {
      el.removeAttribute("data-validation");
      el.removeAttribute("aria-invalid");
    }
    return;
  }

  if (val.length > 0 && (state.dirty || state.touched)) {
    el.setAttribute("data-validation", "valid");
    el.removeAttribute("aria-invalid");
  } else {
    el.removeAttribute("data-validation");
    el.removeAttribute("aria-invalid");
  }
}

/**
 * Pont global de validation en direct pour les formulaires natifs non pilotés par useLiveValidation.
 * Ne modifie jamais la structure DOM gérée par React (attributs data-validation / aria-invalid uniquement)
 * et fournit une région aria-live polie pour les lecteurs d'écran.
 */
export function FormValidationBridge() {
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const states = new WeakMap<FieldControl, TrackedState>();

    const getOrCreate = (el: FieldControl): TrackedState => {
      let s = states.get(el);
      if (!s) {
        s = { dirty: false, touched: false };
        states.set(el, s);
      }
      return s;
    };

    const handleInput = (e: Event) => {
      if (!isManagedElement(e.target)) return;
      const s = getOrCreate(e.target);
      s.dirty = true;
      applyState(e.target, s);
    };

    const handleChange = (e: Event) => {
      if (!isManagedElement(e.target)) return;
      const s = getOrCreate(e.target);
      s.dirty = true;
      s.touched = true;
      applyState(e.target, s);
    };

    const handleBlur = (e: FocusEvent) => {
      if (!isManagedElement(e.target)) return;
      const s = getOrCreate(e.target);
      if (s.dirty || e.target.value.trim().length > 0) {
        s.touched = true;
      }
      applyState(e.target, s);
    };

    const handleInvalid = (e: Event) => {
      if (!isManagedElement(e.target)) return;
      const s = getOrCreate(e.target);
      s.touched = true;
      applyState(e.target, s);
    };

    const handleSubmit = (e: Event) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.dataset.liveForm === "true") return;

      let invalidCount = 0;
      const elements = form.querySelectorAll("input, textarea, select");
      elements.forEach((node) => {
        if (!isManagedElement(node)) return;
        const s = getOrCreate(node);
        s.touched = true;
        applyState(node, s);
        if (!isControlValid(node)) invalidCount += 1;
      });

      if (invalidCount > 0) {
        setAnnouncement(
          invalidCount === 1
            ? "Un champ du formulaire est invalide ou incomplet."
            : `${invalidCount} champs du formulaire sont invalides ou incomplets.`
        );
      } else {
        setAnnouncement("");
      }
    };

    const handleReset = (e: Event) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const elements = form.querySelectorAll("input, textarea, select");
      elements.forEach((node) => {
        if (!(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement)) {
          return;
        }
        states.delete(node);
        node.removeAttribute("data-validation");
        node.removeAttribute("aria-invalid");
      });
      setAnnouncement("");
    };

    document.addEventListener("input", handleInput, true);
    document.addEventListener("change", handleChange, true);
    document.addEventListener("blur", handleBlur, true);
    document.addEventListener("invalid", handleInvalid, true);
    document.addEventListener("submit", handleSubmit, true);
    document.addEventListener("reset", handleReset, true);

    return () => {
      document.removeEventListener("input", handleInput, true);
      document.removeEventListener("change", handleChange, true);
      document.removeEventListener("blur", handleBlur, true);
      document.removeEventListener("invalid", handleInvalid, true);
      document.removeEventListener("submit", handleSubmit, true);
      document.removeEventListener("reset", handleReset, true);
    };
  }, []);

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </div>
  );
}

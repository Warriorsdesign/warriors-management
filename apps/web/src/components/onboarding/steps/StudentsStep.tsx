"use client";

import React, { useMemo, useState } from "react";
import { FileSpreadsheet, GraduationCap, Plus, UserPlus } from "lucide-react";
import { useStudents, createStudent } from "@/lib/hooks/useStudents";
import { useClasses } from "@/lib/hooks/useClasses";
import { useCenters } from "@/lib/hooks/useCenters";
import { useFormations } from "@/lib/hooks/useFormations";
import { ApiClientError, revalidateResource } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import type { OnboardingStateDTO } from "@/lib/api/types";
import type { Gender, IntervalType, PaymentMethod } from "@/lib/types/enums";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { ImportWizard } from "@/components/import/ImportWizard";
import { LoadingButton } from "@/components/ui/loading-button";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { resolvePrerequisite, type OnboardingPrereqStep } from "@/lib/business/prerequisites";
import { cn } from "@/lib/utils";
import {
  useLiveValidation,
  validateContact,
  validateEmail,
  validateNonNegativeNumber,
  validateRequired,
} from "@/lib/validation/liveField";
import { CreatedList, Field, QuotaNote, StepHeader, inputClass, primaryButtonClass } from "../shared";

const PAYMENT_METHODS: PaymentMethod[] = ["Espèces", "Mobile Money", "Virement", "Chèque"];
const INTERVALS: { label: string; value: IntervalType }[] = [
  { label: "1 semaine", value: "1_semaine" }, { label: "2 semaines", value: "2_semaines" },
  { label: "1 mois", value: "1_mois" }, { label: "2 mois", value: "2_mois" },
  { label: "3 mois", value: "3_mois" }, { label: "4 mois", value: "4_mois" },
];

const EMPTY = {
  lastName: "", firstName: "", gender: "Male" as Gender, contact: "", email: "", centerId: "", formationId: "", classId: "", currentLevel: "",
  enrollmentDate: new Date() as Date | undefined, registrationFee: "", paymentMethod: "Espèces" as PaymentMethod,
  installmentsCount: "", installmentInterval: "1_mois" as IntervalType,
};

const OPTIONAL_FIELDS = ["email", "registrationFee", "installmentsCount"] as const;

type Mode = "import" | "manual";

export function StudentsStep({
  limits,
  studentCount,
  onGoToStep,
}: {
  limits: OnboardingStateDTO["limits"];
  studentCount: number;
  onGoToStep?: (step: OnboardingPrereqStep) => void;
}) {
  const { data: students, meta, isLoading } = useStudents({ page: 1, pageSize: 8 });
  const { classes, isLoading: isClassesLoading } = useClasses();
  const { centers, isLoading: isCentersLoading } = useCenters();
  const { formations, isLoading: isFormationsLoading } = useFormations();
  const missingPrereq = resolvePrerequisite("student", {
    isLoading: isCentersLoading || isFormationsLoading || isClassesLoading,
    centers: centers.length,
    formations: formations.length,
    classes: classes.length,
    openClasses: classes.filter((c) => c.status === "ouverte").length,
  });
  const [mode, setMode] = useState<Mode>("import");
  const [form, setForm] = useState(EMPTY);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cascade centre -> formation -> classe (comme le formulaire d'inscription des étudiants) :
  // formations proposées dans le centre, puis classes ouvertes de cette formation dans ce centre.
  // Un seul centre : il est choisi d'office.
  const centerId = centers.length === 1 ? centers[0].id : form.centerId;
  const centerFormations = centerId ? formations.filter((f) => f.centers.some((c) => c.id === centerId)) : [];
  const formationClasses = centerId && form.formationId
    ? classes.filter((c) => c.centerId === centerId && c.formationId === form.formationId && c.status === "ouverte")
    : [];
  const selectedFormation = formations.find((f) => f.id === form.formationId);

  const values = useMemo(() => ({ ...form, centerId }), [form, centerId]);
  const maxFee = selectedFormation?.totalCost;
  const rules = useMemo(
    () => ({
      lastName: (v: string) => validateRequired(v, "Le nom est requis."),
      firstName: (v: string) => validateRequired(v, "Le prénom est requis."),
      contact: (v: string) => validateContact(v),
      email: (v: string) => validateEmail(v, { required: false, invalidMessage: "Email invalide." }),
      centerId: (v: string) => validateRequired(v, "Le centre est requis."),
      formationId: (v: string) => validateRequired(v, "La formation est requise."),
      classId: (v: string) => validateRequired(v, "La classe est requise."),
      enrollmentDate: (v: Date | undefined) => (v ? "" : "La date d'inscription est requise."),
      registrationFee: (v: string) =>
        validateNonNegativeNumber(v, {
          required: false,
          max: maxFee,
          invalidMessage: "Montant invalide.",
          maxMessage: "Supérieur au coût de la formation.",
        }),
      installmentsCount: (v: string) =>
        validateNonNegativeNumber(v, { required: false, integer: true, invalidMessage: "Nombre invalide." }),
    }),
    [maxFee]
  );
  const validation = useLiveValidation(values, rules, { optionalFields: OPTIONAL_FIELDS });

  const update = (patch: Partial<typeof EMPTY>, changed = false) => {
    setForm((f) => ({ ...f, ...patch }));
    for (const key of Object.keys(patch) as (keyof typeof EMPTY)[]) {
      if (key in rules) {
        const k = key as keyof typeof values;
        if (changed) validation.markChanged(k);
        else validation.markDirty(k);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;
    const registrationFee = form.registrationFee ? Number(form.registrationFee) : 0;
    const installmentsCount = form.installmentsCount ? parseInt(form.installmentsCount, 10) : 0;

    setIsSubmitting(true);
    try {
      await createStudent({
        lastName: form.lastName.trim(),
        firstName: form.firstName.trim(),
        gender: form.gender,
        contact: form.contact.trim(),
        email: form.email.trim() || undefined,
        classId: form.classId,
        currentLevel: form.currentLevel || undefined,
        enrollmentDate: form.enrollmentDate!.toISOString(),
        registrationFee,
        paymentMethod: form.paymentMethod,
        installmentsCount,
        installmentInterval: form.installmentInterval,
      });
      await revalidateResource("/api/onboarding");
      setForm({ ...EMPTY, centerId: form.centerId, formationId: form.formationId, classId: form.classId });
      validation.reset();
      useUIStore.getState().showToast("L'étudiant a été inscrit avec succès.", "success");
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <StepHeader
        icon={GraduationCap}
        title="Vos étudiants"
        description="Inscrivez vos premiers apprenants. Chaque étudiant est rattaché à une classe et reçoit automatiquement son échéancier de paiement."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {([
          { key: "import", icon: FileSpreadsheet, title: "Vous avez déjà vos données ?", text: "Importez-les depuis Excel et évitez la saisie manuelle." },
          { key: "manual", icon: UserPlus, title: "Ajouter manuellement", text: "Saisissez vos étudiants un par un." },
        ] as const).map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => setMode(option.key)}
            className={cn(
              "flex items-start gap-3 text-left rounded-xl border p-4 transition-all",
              mode === option.key ? "border-primary bg-primary-soft ring-1 ring-primary" : "border-border bg-card hover:border-primary hover:shadow-md"
            )}
          >
            <option.icon className={cn("w-5 h-5 mt-0.5 shrink-0", mode === option.key ? "text-primary" : "text-muted-foreground")} />
            <span>
              <span className="block text-sm font-semibold text-foreground">{option.title}</span>
              <span className="block text-xs text-muted-foreground mt-0.5">{option.text}</span>
            </span>
          </button>
        ))}
      </div>

      <QuotaNote used={studentCount} max={limits?.maxStudents} noun="étudiants" />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
        <div className="xl:col-span-3 rounded-xl border border-border bg-card p-5">
          {mode === "import" ? (
            <ImportWizard
              types={["students", "classes", "formations"]}
              defaultType={classes.length === 0 ? "formations" : "students"}
              onNavigateStep={onGoToStep}
            />
          ) : missingPrereq ? (
            <PrerequisiteNotice
              issue={missingPrereq}
              onNavigateStep={onGoToStep}
              className="border-0 p-2 bg-transparent"
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate data-live-form="true">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Nom" error={validation.getError("lastName")}>
                  <input type="text" value={form.lastName} onChange={(e) => update({ lastName: e.target.value })} {...validation.inputProps("lastName")} className={inputClass(validation.getState("lastName"))} placeholder="Ex : Mbarga" />
                </Field>
                <Field label="Prénom" error={validation.getError("firstName")}>
                  <input type="text" value={form.firstName} onChange={(e) => update({ firstName: e.target.value })} {...validation.inputProps("firstName")} className={inputClass(validation.getState("firstName"))} placeholder="Ex : Jean-Paul" />
                </Field>
                <Field label="Genre">
                  <Select value={form.gender} onChange={(v) => update({ gender: v as Gender }, true)} options={[{ label: "Masculin", value: "Male" }, { label: "Féminin", value: "Female" }]} />
                </Field>
                <Field label="Contact" error={validation.getError("contact")}>
                  <input type="tel" value={form.contact} onChange={(e) => update({ contact: e.target.value })} {...validation.inputProps("contact")} className={inputClass(validation.getState("contact"))} placeholder="Ex : 699 11 22 33" />
                </Field>
                <Field label="Email (optionnel)" error={validation.getError("email")} className="sm:col-span-2">
                  <input type="email" value={form.email} onChange={(e) => update({ email: e.target.value })} {...validation.inputProps("email")} className={inputClass(validation.getState("email"))} placeholder="Ex : jp.mbarga@gmail.com" />
                </Field>
                <Field label="Centre" error={validation.getError("centerId")}>
                  <Select
                    value={centerId}
                    onChange={(v) => update({ centerId: v, formationId: "", classId: "", currentLevel: "" }, true)}
                    onBlur={() => validation.markTouched("centerId")}
                    validationState={validation.getState("centerId")}
                    placeholder="Sélectionner un centre"
                    options={centers.map((c) => ({ label: c.name, value: c.id }))}
                  />
                </Field>
                <Field label="Formation" error={validation.getError("formationId")}>
                  <Select
                    value={form.formationId}
                    onChange={(v) => update({ formationId: v, classId: "", currentLevel: "" }, true)}
                    onBlur={() => validation.markTouched("formationId")}
                    validationState={validation.getState("formationId")}
                    placeholder={!centerId ? "Choisissez d'abord un centre" : centerFormations.length ? "Sélectionner une formation" : "Aucune formation dans ce centre"}
                    disabled={!centerId}
                    isSearchable
                    options={centerFormations.map((f) => ({ label: f.name, value: f.id }))}
                  />
                </Field>
                <Field label="Classe" error={validation.getError("classId")}>
                  <Select
                    value={form.classId}
                    onChange={(v) => update({ classId: v }, true)}
                    onBlur={() => validation.markTouched("classId")}
                    validationState={validation.getState("classId")}
                    placeholder={!form.formationId ? "Choisissez d'abord une formation" : formationClasses.length ? "Sélectionner une classe" : "Aucune classe ouverte pour cette formation"}
                    disabled={!form.formationId}
                    isSearchable
                    options={formationClasses.map((c) => ({ label: c.name, value: c.id }))}
                  />
                </Field>
                {selectedFormation?.hasLevels && (
                  <Field label="Niveau initial">
                    <Select value={form.currentLevel} onChange={(v) => update({ currentLevel: v }, true)} placeholder="Sélectionner un niveau" options={selectedFormation.levels.map((l) => ({ label: l.name, value: l.id }))} />
                  </Field>
                )}
                <Field label="Date d'inscription" error={validation.getError("enrollmentDate")}>
                  <DatePicker value={form.enrollmentDate} onChange={(d) => update({ enrollmentDate: d }, true)} validationState={validation.getState("enrollmentDate")} />
                </Field>
                <Field label="Frais d'inscription payés (FCFA)" error={validation.getError("registrationFee")}>
                  <input type="number" min={0} value={form.registrationFee} onChange={(e) => update({ registrationFee: e.target.value })} {...validation.inputProps("registrationFee")} className={inputClass(validation.getState("registrationFee"))} placeholder="0" />
                </Field>
                <Field label="Mode de paiement">
                  <Select value={form.paymentMethod} onChange={(v) => update({ paymentMethod: v as PaymentMethod }, true)} options={PAYMENT_METHODS.map((m) => ({ label: m, value: m }))} />
                </Field>
                <Field label="Nombre d'échéances" error={validation.getError("installmentsCount")}>
                  <input type="number" min={0} value={form.installmentsCount} onChange={(e) => update({ installmentsCount: e.target.value })} {...validation.inputProps("installmentsCount")} className={inputClass(validation.getState("installmentsCount"))} placeholder="0" />
                </Field>
                <Field label="Intervalle des échéances">
                  <Select value={form.installmentInterval} onChange={(v) => update({ installmentInterval: v as IntervalType })} options={INTERVALS} />
                </Field>
              </div>
              <div className="flex justify-end">
                <LoadingButton type="submit" loading={isSubmitting} loadingText="Enregistrement..." disabled={classes.length === 0} icon={<Plus className="w-4 h-4" />} className={primaryButtonClass}>
                  Inscrire l&apos;étudiant
                </LoadingButton>
              </div>
            </form>
          )}
        </div>
        <div className="xl:col-span-2">
          <CreatedList
            title={`Étudiants inscrits${meta && meta.total > students.length ? ` (${students.length} derniers)` : ""}`}
            isLoading={isLoading}
            emptyText="Aucun étudiant pour le moment."
            items={students.map((s) => ({ id: s.id, label: `${s.firstName} ${s.lastName}`, detail: `${s.matricule} · ${s.contact}` }))}
          />
          {meta && meta.total > students.length && (
            <p className="text-xs text-muted-foreground mt-2 text-right">{new Intl.NumberFormat("fr-FR").format(meta.total)} étudiants au total</p>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, Layers, Plus } from "lucide-react";
import { useFormations, createFormation } from "@/lib/hooks/useFormations";
import { useCenters } from "@/lib/hooks/useCenters";
import { FormationCentersField, defaultFormationCenters } from "@/components/formations/FormationCentersField";
import { ApiClientError, revalidateResource } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import { Modal } from "@/components/ui/modal";
import { LoadingButton } from "@/components/ui/loading-button";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { ImportWizard } from "@/components/import/ImportWizard";
import { resolvePrerequisite, type OnboardingPrereqStep } from "@/lib/business/prerequisites";
import {
  useLiveValidation,
  validateNonNegativeNumber,
  validatePositiveInt,
  validateRequired,
} from "@/lib/validation/liveField";
import { CreatedList, Field, StepHeader, inputClass, primaryButtonClass, secondaryButtonClass } from "../shared";

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const EMPTY = { name: "", duration: "", totalCost: "", hasLevels: false, levelCount: "" };

export function FormationsStep({ onGoToStep }: { onGoToStep?: (step: OnboardingPrereqStep) => void }) {
  const { formations, isLoading } = useFormations();
  const { centers, isLoading: isCentersLoading } = useCenters();
  const missingPrereq = resolvePrerequisite("formation", {
    isLoading: isCentersLoading,
    centers: centers.length,
  });
  const [centerIds, setCenterIds] = useState<string[]>([]);
  // Un seul centre créé à l'étape précédente : pré-sélectionné.
  useEffect(() => {
    if (centerIds.length === 0) setCenterIds(defaultFormationCenters(centers));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centers]);
  const [form, setForm] = useState(EMPTY);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const values = useMemo(() => ({ ...form, centerIds }), [form, centerIds]);
  const rules = useMemo(
    () => ({
      name: (v: string) => validateRequired(v, "Veuillez renseigner le nom de la formation."),
      duration: (v: string) => validatePositiveInt(v, { requiredMessage: "La durée est requise.", invalidMessage: "Durée invalide." }),
      totalCost: (v: string) =>
        validateNonNegativeNumber(v, { requiredMessage: "Le coût total est requis.", invalidMessage: "Coût total invalide." }),
      levelCount: (v: string, all: typeof values) =>
        all.hasLevels
          ? validatePositiveInt(v, { requiredMessage: "Le nombre de niveaux est requis.", invalidMessage: "Nombre de niveaux invalide." })
          : "",
      centerIds: (v: string[]) => (v.length === 0 ? "Veuillez choisir au moins un centre." : ""),
    }),
    []
  );
  const validation = useLiveValidation(values, rules);

  const update = (patch: Partial<typeof EMPTY>) => {
    setForm((f) => ({ ...f, ...patch }));
    for (const key of Object.keys(patch) as (keyof typeof EMPTY)[]) {
      if (key === "hasLevels") validation.markChanged(key);
      else validation.markDirty(key);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;

    const duration = parseInt(form.duration, 10);
    const totalCost = Number(form.totalCost.replace(/\s/g, ""));
    const levelCount = parseInt(form.levelCount, 10);

    setIsSubmitting(true);
    try {
      await createFormation({
        name: form.name.trim(),
        duration,
        totalCost,
        hasLevels: form.hasLevels,
        levelCount: form.hasLevels ? levelCount : undefined,
        centerIds,
      });
      await revalidateResource("/api/onboarding");
      setForm(EMPTY);
      setCenterIds(defaultFormationCenters(centers));
      validation.reset();
      useUIStore.getState().showToast("La formation a été créée avec succès.", "success");
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <StepHeader
          icon={Layers}
          title="Vos formations"
          description="Les programmes que vous proposez, avec leur durée et leur coût. Le coût sert de base aux échéanciers de paiement des étudiants."
        />
        <button type="button" onClick={() => setIsImportOpen(true)} className={secondaryButtonClass}>
          <FileSpreadsheet className="w-4 h-4" /> Importer depuis Excel
        </button>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {missingPrereq ? (
          <PrerequisiteNotice issue={missingPrereq} onNavigateStep={onGoToStep} />
        ) : (
        <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-5 space-y-4" noValidate data-live-form="true">
          <h3 className="text-sm font-semibold text-foreground">Ajouter une formation</h3>
          <Field label="Nom de la formation" error={validation.getError("name")}>
            <input type="text" value={form.name} onChange={(e) => update({ name: e.target.value })} {...validation.inputProps("name")} className={inputClass(validation.getState("name"))} placeholder="Ex : Formation en Comptabilité" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Durée (mois)" error={validation.getError("duration")}>
              <input type="number" min={1} value={form.duration} onChange={(e) => update({ duration: e.target.value })} {...validation.inputProps("duration")} className={inputClass(validation.getState("duration"))} placeholder="Ex : 12" />
            </Field>
            <Field label="Coût total (FCFA)" error={validation.getError("totalCost")}>
              <input type="number" min={0} value={form.totalCost} onChange={(e) => update({ totalCost: e.target.value })} {...validation.inputProps("totalCost")} className={inputClass(validation.getState("totalCost"))} placeholder="Ex : 350000" />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input type="checkbox" data-live-managed="true" checked={form.hasLevels} onChange={(e) => update({ hasLevels: e.target.checked })} className="rounded border-border accent-[var(--primary)]" />
            Formation découpée en niveaux
          </label>
          {form.hasLevels && (
            <Field label="Nombre de niveaux" error={validation.getError("levelCount")}>
              <input type="number" min={1} value={form.levelCount} onChange={(e) => update({ levelCount: e.target.value })} {...validation.inputProps("levelCount")} className={inputClass(validation.getState("levelCount"))} placeholder="Ex : 3" />
            </Field>
          )}
          <FormationCentersField
            centers={centers}
            value={centerIds}
            locked={false}
            error={validation.getError("centerIds")}
            validationState={validation.getState("centerIds")}
            onChange={(ids) => {
              setCenterIds(ids);
              validation.markChanged("centerIds");
            }}
          />
          <div className="flex justify-end">
            <LoadingButton type="submit" loading={isSubmitting} loadingText="Enregistrement..." icon={<Plus className="w-4 h-4" />} className={primaryButtonClass}>
              Ajouter la formation
            </LoadingButton>
          </div>
        </form>
        )}
        <CreatedList
          title="Formations configurées"
          isLoading={isLoading}
          emptyText="Aucune formation pour le moment. Exemples : Informatique, Comptabilité, Marketing Digital, Gestion."
          items={formations.map((f) => ({
            id: f.id,
            label: f.name,
            detail: `${f.duration} mois · ${fmt(f.totalCost)} FCFA${f.hasLevels ? ` · ${f.levelCount} niveau(x)` : ""} · ${f.centers.map((c) => c.name).join(", ")}`,
          }))}
        />
      </div>

      <Modal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} title="Importer des formations" className="sm:max-w-3xl">
        <ImportWizard types={["formations"]} onNavigateStep={onGoToStep} />
      </Modal>
    </div>
  );
}

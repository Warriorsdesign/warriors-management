"use client";

import React, { useMemo, useState } from "react";
import { Plus, Edit, Search, X, Check, MoreHorizontal, Trash2, Lock } from "lucide-react";
import { formatCurrency, cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { FieldError } from "@/components/ui/field-feedback";
import { TableSkeleton } from "@/components/ui/skeleton";
import { resolvePrerequisite } from "@/lib/business/prerequisites";
import { useFormations, createFormation, updateFormation, deleteFormation, renameFormationLevel } from "@/lib/hooks/useFormations";
import { useCenters } from "@/lib/hooks/useCenters";
import { useStudents } from "@/lib/hooks/useStudents";
import { useCan, useSession } from "@/lib/hooks/useSession";
import { FormationCentersField, defaultFormationCenters } from "@/components/formations/FormationCentersField";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { ApiClientError } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import {
  fieldStateClass,
  useLiveValidation,
  validateNonNegativeNumber,
  validatePositiveInt,
  validateRequired,
} from "@/lib/validation/liveField";
import type { FormationDTO } from "@/lib/api/types";

export default function FormationsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery);
  const selectedCenterIds = useUIStore((state) => state.selectedCenterIds);
  const { formations, isLoading } = useFormations({ search: debouncedSearch, centerId: selectedCenterIds });
  const { centers, isLoading: isCentersLoading } = useCenters();
  const missingPrereq = resolvePrerequisite("formation", {
    isLoading: isCentersLoading,
    centers: centers.length,
  });
  const canWrite = useCan("formations", "write");
  const { roles } = useSession();
  // Formation enseignée dans plusieurs centres : modification réservée aux administrateurs (contrôlé aussi côté API).
  const canEditFormation = (f: FormationDTO) => canWrite && (roles.includes("ADMIN") || !f.sharedAcrossCenters);
  // Non-administrateur n'ayant accès qu'à un centre : ce centre est imposé à ses formations.
  const isCenterLocked = !roles.includes("ADMIN") && centers.length === 1;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFormation, setEditingFormation] = useState<FormationDTO | null>(null);
  const [selectedFormationId, setSelectedFormationId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [formationToDelete, setFormationToDelete] = useState<FormationDTO | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // For inline level editing
  const [editingLevelId, setEditingLevelId] = useState<string | null>(null);
  const [editingLevelName, setEditingLevelName] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    duration: "",
    totalCost: "",
    hasLevels: false,
    levelCount: "",
    status: "actif",
    centerIds: [] as string[],
  });

  const formRules = useMemo(
    () => ({
      name: (v: string) => validateRequired(v, "Veuillez renseigner le nom de la formation."),
      duration: (v: string) => validatePositiveInt(v, { requiredMessage: "La durée est requise.", invalidMessage: "Durée invalide." }),
      totalCost: (v: string) =>
        validateNonNegativeNumber(v, { requiredMessage: "Le coût total est requis.", invalidMessage: "Coût total invalide." }),
      levelCount: (v: string, all: typeof formData) =>
        all.hasLevels
          ? validatePositiveInt(v, { requiredMessage: "Le nombre de niveaux est requis.", invalidMessage: "Nombre de niveaux invalide." })
          : "",
      centerIds: (v: string[]) => (v.length === 0 ? "Veuillez choisir au moins un centre." : ""),
    }),
    []
  );
  const validation = useLiveValidation(formData, formRules);

  // Effectifs de la formation dépliée, chargés uniquement à la demande (évite de charger
  // tous les étudiants de l'organisation au premier rendu de la page).
  const { data: expandedStudents } = useStudents(
    selectedFormationId ? { formationId: [selectedFormationId], centerId: selectedCenterIds, pageSize: 100 } : null
  );

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as Element).closest('.action-dropdown-container')) return;
      setOpenDropdownId(null);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const openAddModal = () => {
    setEditingFormation(null);
    setFormData({
      name: "",
      duration: "",
      totalCost: "",
      hasLevels: false,
      levelCount: "",
      status: "actif",
      centerIds: defaultFormationCenters(centers),
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const openEditModal = (f: FormationDTO) => {
    setEditingFormation(f);
    setFormData({
      name: f.name,
      duration: f.duration ? f.duration.toString() : "",
      totalCost: f.totalCost.toString(),
      hasLevels: f.hasLevels || false,
      levelCount: f.levelCount ? f.levelCount.toString() : "",
      status: f.status || "actif",
      centerIds: f.centers.map((c) => c.id),
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validation.validateAll()) return;

    const levelCount = formData.hasLevels && formData.levelCount ? parseInt(formData.levelCount) : undefined;

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name,
        duration: parseInt(formData.duration, 10),
        totalCost: parseInt(formData.totalCost, 10),
        hasLevels: formData.hasLevels,
        levelCount,
        status: formData.status as "actif" | "inactif",
        centerIds: formData.centerIds,
      };
      if (editingFormation) {
        await updateFormation(editingFormation.id, payload);
        useUIStore.getState().showToast("Formation modifiée avec succès.", "success");
      } else {
        await createFormation(payload);
        useUIStore.getState().showToast("Formation créée avec succès.", "success");
      }
      setIsModalOpen(false);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveLevelName = async (formationId: string, levelId: string) => {
    if (!editingLevelName.trim()) return;
    try {
      await renameFormationLevel(formationId, levelId, editingLevelName);
      setEditingLevelId(null);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    }
  };

  const handleDelete = async () => {
    if (!formationToDelete) return;
    try {
      await deleteFormation(formationToDelete.id);
      useUIStore.getState().showToast("Formation supprimée avec succès.", "success");
      setFormationToDelete(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'FORMATION_HAS_CLASSES') {
        useUIStore.getState().showToast("Impossible de supprimer : des classes utilisent encore cette formation.", "error");
      } else {
        useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
      }
      setFormationToDelete(null);
    }
  };


  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Formations</h1>
          <p className="text-sm text-muted-foreground mt-1">Gérez le catalogue des formations proposées et leurs niveaux.</p>
        </div>
        {canWrite && (
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Créer une formation
          </button>
        )}
      </div>

      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
        <div className="relative w-full md:w-1/2">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Rechercher une formation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-10 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-primary transition-all duration-300 hover:shadow-md hover:border-primary/50 focus:shadow-md"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-none overflow-hidden">
        {!isLoading && formations.length === 0 ? (
          <div className="p-8 text-center">
            <h3 className="text-lg font-medium text-foreground mb-2">Aucune formation</h3>
            <p className="text-sm text-muted-foreground">Il n’y a actuellement aucune formation enregistrée.</p>
          </div>
        ) : (
          <div className="overflow-x-auto pb-24 min-h-[250px]">
            <table className="w-full text-sm text-left">
              <thead className="bg-secondary/50 text-muted-foreground uppercase text-xs tracking-wider">
                <tr>
                  <th className="px-6 py-4 font-medium">Formation</th>
                  <th className="px-6 py-4 font-medium">Durée</th>
                  <th className="px-6 py-4 font-medium">Niveaux</th>
                  <th className="px-6 py-4 font-medium">Frais</th>
                  <th className="px-6 py-4 font-medium">Centres</th>
                  <th className="px-6 py-4 font-medium">Statut</th>
                  {canWrite && <th className="px-6 py-4 font-medium text-right"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? <TableSkeleton rows={5} columns={canWrite ? 7 : 6} /> : formations.map((f, idx) => (
                  <React.Fragment key={f.id}>
                    <tr
                      onClick={() => setSelectedFormationId(selectedFormationId === f.id ? null : f.id)}
                      className={`hover:bg-secondary/30 transition-colors cursor-pointer ${selectedFormationId === f.id ? 'bg-secondary/20' : ''}`}
                    >
                      <td className="px-6 py-4 font-medium text-foreground">{f.name}</td>
                      <td className="px-6 py-4 text-muted-foreground">{f.duration} mois</td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {f.hasLevels ? `${f.levelCount || f.levels?.length || 0} niveaux` : '-'}
                      </td>
                      <td className="px-6 py-4 font-medium">{formatCurrency(f.totalCost)}</td>
                      <td className="px-6 py-4 text-muted-foreground">{f.centers.map((c) => c.name).join(', ') || '-'}</td>
                      <td className="px-6 py-4">
                        <Badge variant="outline" className={`font-normal ${f.status === 'inactif' ? 'bg-red-50 text-red-600 border-red-200' : 'bg-green-50 text-green-600 border-green-200'}`}>
                          {f.status === 'inactif' ? 'Inactif' : 'Actif'}
                        </Badge>
                      </td>
                      {canWrite && !canEditFormation(f) && (
                        <td className="px-6 py-4 text-right">
                          <span className="relative inline-flex group/lock p-1.5 text-muted-foreground" onClick={(e) => e.stopPropagation()}>
                            <Lock className="w-4 h-4" />
                            <span className="pointer-events-none absolute right-0 top-full mt-1 w-64 rounded-md border border-border bg-background px-3 py-2 text-left text-xs font-normal text-muted-foreground shadow-lg opacity-0 group-hover/lock:opacity-100 transition-opacity z-50">
                              Formation enseignée dans plusieurs centres : seul un administrateur peut la modifier ou la supprimer.
                            </span>
                          </span>
                        </td>
                      )}
                      {canEditFormation(f) && (
                        <td className="px-6 py-4 text-right">
                          <div className="relative inline-flex items-center action-dropdown-container">
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenDropdownId(openDropdownId === f.id ? null : f.id);
                              }}
                              className="action-dropdown-trigger p-1.5 text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <MoreHorizontal className="w-5 h-5" />
                            </button>
                            {openDropdownId === f.id && (
                              <div className={`absolute right-0 w-36 bg-background border border-border rounded-md shadow-lg py-1 z-50 ${idx >= formations.length - 2 && formations.length > 2 ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
                                <button
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    openEditModal(f);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                                >
                                  <Edit className="w-4 h-4" /> Modifier
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFormationToDelete(f);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 w-full text-left"
                                >
                                  <Trash2 className="w-4 h-4" /> Supprimer
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>

                    {/* Inline Expandable Levels Panel */}
                    {selectedFormationId === f.id && f.hasLevels && f.levels && f.levels.length > 0 && (
                      <tr className="bg-secondary/5 border-b border-border">
                        <td colSpan={7} className="p-0">
                          <div className="p-6 animate-in fade-in slide-in-from-top-2 duration-300">
                            <div className="bg-background border border-border rounded-lg p-5 max-w-3xl">
                              <h3 className="text-sm font-semibold text-foreground mb-3 pb-2 border-b border-border flex items-center justify-between">
                                <span>Niveaux — {f.name}</span>
                              </h3>
                              <div className="space-y-0">
                                {f.levels.map((level) => {
                                  const enrolledCount = (expandedStudents ?? []).filter(
                                    s => s.currentLevel === level.id
                                  ).length;

                                  return (
                                    <div key={level.id} className="flex items-center justify-between py-2.5 border-b border-border/50 last:border-0 group">
                                      <div className="flex items-center gap-2 flex-1">
                                        {editingLevelId === level.id ? (
                                          <div className="flex items-center gap-2 w-full max-w-sm">
                                            <input
                                              type="text"
                                              value={editingLevelName}
                                              onChange={(e) => setEditingLevelName(e.target.value)}
                                              className="flex-1 px-3 py-1 text-sm border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary bg-background"
                                              autoFocus
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') saveLevelName(f.id, level.id);
                                                if (e.key === 'Escape') setEditingLevelId(null);
                                              }}
                                            />
                                            <button
                                              onClick={() => saveLevelName(f.id, level.id)}
                                              className="p-1 text-primary hover:bg-primary/10 rounded"
                                            >
                                              <Check className="w-4 h-4" />
                                            </button>
                                            <button
                                              onClick={() => setEditingLevelId(null)}
                                              className="p-1 text-muted-foreground hover:bg-secondary rounded"
                                            >
                                              <X className="w-4 h-4" />
                                            </button>
                                          </div>
                                        ) : (
                                          <div className="flex items-center gap-2">
                                            <span className="text-sm font-medium text-foreground">{level.name}</span>
                                            {canEditFormation(f) && (
                                              <button
                                                onClick={() => {
                                                  setEditingLevelId(level.id);
                                                  setEditingLevelName(level.name);
                                                }}
                                                className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-primary transition-opacity"
                                                title="Modifier le nom du niveau"
                                              >
                                                <Edit className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                      <div className="text-sm text-muted-foreground">
                                        {enrolledCount} inscrit{enrolledCount > 1 ? 's' : ''}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title={editingFormation ? "Éditer la formation" : "Créer une formation"}
      >
        {!editingFormation && missingPrereq ? (
          <PrerequisiteNotice
            issue={missingPrereq}
            onClose={() => setIsModalOpen(false)}
            className="border-0 p-2 bg-transparent"
          />
        ) : (
        <form onSubmit={handleFormSubmit} className="space-y-4 pt-2" noValidate data-live-form="true">
          <div className="space-y-2">
            <label className="text-sm font-medium">Nom de la formation</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => {
                setFormData({ ...formData, name: e.target.value });
                validation.markDirty("name");
              }}
              {...validation.inputProps("name")}
              className={cn(
                "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                fieldStateClass(validation.getState("name")),
                validation.getState("name") === "invalid" && "animate-shake"
              )}
              placeholder="Ex: Formation Fullstack"
            />
            <FieldError message={validation.getError("name")} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Durée (mois)</label>
              <input
                type="number"
                value={formData.duration}
                onChange={(e) => {
                  setFormData({ ...formData, duration: e.target.value });
                  validation.markDirty("duration");
                }}
                {...validation.inputProps("duration")}
                className={cn(
                  "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                  fieldStateClass(validation.getState("duration")),
                  validation.getState("duration") === "invalid" && "animate-shake"
                )}
                placeholder="Ex: 9"
              />
              <FieldError message={validation.getError("duration")} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Frais (FCFA)</label>
              <input
                type="number"
                value={formData.totalCost}
                onChange={(e) => {
                  setFormData({ ...formData, totalCost: e.target.value });
                  validation.markDirty("totalCost");
                }}
                {...validation.inputProps("totalCost")}
                min="0"
                className={cn(
                  "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                  fieldStateClass(validation.getState("totalCost")),
                  validation.getState("totalCost") === "invalid" && "animate-shake"
                )}
              />
              <FieldError message={validation.getError("totalCost")} />
            </div>
          </div>

          <FormationCentersField
            centers={centers}
            value={formData.centerIds}
            locked={isCenterLocked}
            error={validation.getError("centerIds")}
            validationState={validation.getState("centerIds")}
            onChange={(centerIds) => {
              setFormData({ ...formData, centerIds });
              validation.markChanged("centerIds");
            }}
          />

          <div className="space-y-2">
            <label className="text-sm font-medium">Statut</label>
            <Select
              value={formData.status}
              onChange={(val) => setFormData({ ...formData, status: val })}
              options={[
                { value: "actif", label: "Actif" },
                { value: "inactif", label: "Inactif" }
              ]}
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              data-live-managed="true"
              checked={formData.hasLevels}
              onChange={e => {
                setFormData({ ...formData, hasLevels: e.target.checked });
                validation.markChanged("hasLevels");
              }}
              id="has_levels"
              className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
            />
            <label htmlFor="has_levels" className="text-sm font-medium">Cette formation a des niveaux (ex: Débutant, Avancé)</label>
          </div>

          {formData.hasLevels && (
            <div className="space-y-2 pt-2 animate-in fade-in">
              <label className="text-sm font-medium text-muted-foreground">Nombre de niveaux</label>
              <input
                type="number"
                value={formData.levelCount}
                onChange={(e) => {
                  setFormData({ ...formData, levelCount: e.target.value });
                  validation.markDirty("levelCount");
                }}
                {...validation.inputProps("levelCount")}
                min="1"
                className={cn(
                  "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                  fieldStateClass(validation.getState("levelCount")),
                  validation.getState("levelCount") === "invalid" && "animate-shake"
                )}
              />
              <FieldError message={validation.getError("levelCount")} />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium border border-border rounded-md hover:bg-secondary transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? "Enregistrement..." : (editingFormation ? "Enregistrer" : "Créer")}
            </button>
          </div>
        </form>
        )}
      </Modal>

      <Modal
        isOpen={!!formationToDelete}
        onClose={() => setFormationToDelete(null)}
        title="Supprimer cette formation ?"
      >
        <div className="space-y-6 py-2">
          <div className="flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
              <Trash2 className="w-8 h-8 text-red-500" />
            </div>
            <p className="text-sm text-muted-foreground max-w-sm">
              Vous êtes sur le point de supprimer <span className="font-semibold text-foreground">{formationToDelete?.name}</span>.
              <br />Cette action est <span className="text-destructive font-medium">définitive</span> et supprimera toutes les données associées.
            </p>
          </div>

          <div className="flex justify-center gap-3 pt-4">
            <button
              onClick={() => setFormationToDelete(null)}
              className="px-5 py-2.5 rounded-md text-sm font-medium border border-border hover:bg-secondary transition-colors"
            >
              Annuler
            </button>
            <button
              onClick={handleDelete}
              className="px-5 py-2.5 rounded-md text-sm font-medium bg-red-600 text-white hover:bg-red-700 shadow-sm transition-colors"
            >
              Oui, supprimer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

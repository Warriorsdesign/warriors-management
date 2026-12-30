"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, MoreHorizontal, Edit, Archive, Search, X, LayoutGrid, List } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { ArchiveConfirmModal } from "@/components/ui/archive-confirm-modal";
import { LoadingButton } from "@/components/ui/loading-button";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { Select } from "@/components/ui/select";
import { FieldError } from "@/components/ui/field-feedback";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { FormationFolderIcon } from "@/components/formations/FormationFolderIcon";
import { resolvePrerequisite } from "@/lib/business/prerequisites";
import { useClasses, createClass, updateClass, deleteClass } from "@/lib/hooks/useClasses";
import { useFormations } from "@/lib/hooks/useFormations";
import { useCenters } from "@/lib/hooks/useCenters";
import { useCan, useSession } from "@/lib/hooks/useSession";
import { ApiClientError } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import type { ClassDTO } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import {
  fieldStateClass,
  useLiveValidation,
  validatePositiveInt,
  validateRequired,
} from "@/lib/validation/liveField";

function getClassStatusLabel(status: ClassDTO["status"]) {
  if (status === "ouverte") {
    return { label: "Ouverte", className: "text-emerald-600 dark:text-emerald-400" };
  }
  if (status === "cloturee") {
    return { label: "Clôturée", className: "text-muted-foreground" };
  }
  return { label: "Complète", className: "text-rose-600 dark:text-rose-400" };
}

export default function ClassesPage() {
  const selectedCenterIds = useUIStore((state) => state.selectedCenterIds);
  const { classes, isLoading } = useClasses({ centerId: selectedCenterIds });
  const { formations, isLoading: isFormationsLoading } = useFormations();
  const { centers, isLoading: isCentersLoading } = useCenters();
  const missingPrereq = resolvePrerequisite("class", {
    isLoading: isCentersLoading || isFormationsLoading,
    centers: centers.length,
    formations: formations.length,
  });
  const canWrite = useCan("classes", "write");
  const { roles } = useSession();
  const isAdmin = roles.includes("ADMIN");
  const showMultipleCenters = centers.length > 1;

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [formationFilter, setFormationFilter] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassDTO | null>(null);
  const [classToDelete, setClassToDelete] = useState<ClassDTO | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    formationId: "",
    centerId: "",
    capacity: "30",
  });

  const minCapacity = editingClass ? Math.max(1, editingClass.enrolledCount) : 1;

  const formRules = useMemo(
    () => ({
      name: (v: string) => validateRequired(v, "Veuillez renseigner le nom de la classe."),
      formationId: (v: string) => validateRequired(v, "Veuillez sélectionner une formation."),
      centerId: (v: string) => validateRequired(v, "Veuillez sélectionner un centre."),
      capacity: (v: string) => {
        const baseError = validatePositiveInt(v, { requiredMessage: "La capacité est requise.", invalidMessage: "Capacité invalide." });
        if (baseError) return baseError;
        if (editingClass && parseInt(v, 10) < editingClass.enrolledCount) {
          return `La capacité doit être au moins égale aux ${editingClass.enrolledCount} étudiant${editingClass.enrolledCount > 1 ? "s" : ""} déjà inscrit${editingClass.enrolledCount > 1 ? "s" : ""}.`;
        }
        return "";
      },
    }),
    [editingClass]
  );
  const validation = useLiveValidation(formData, formRules);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as Element).closest(".action-dropdown-container")) return;
      setOpenDropdownId(null);
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const getFormationName = (id: string) => {
    const f = formations.find((f) => f.id === id);
    return f ? f.name : "Inconnue";
  };

  const getCenterName = (id: string) => {
    const c = centers.find((center) => center.id === id);
    return c ? c.name : "";
  };

  // Une classe ne s'ouvre que dans un centre où sa formation est proposée (contrôlé aussi côté API).
  const centersOfFormation = (formationId: string) =>
    (formations.find((f) => f.id === formationId)?.centers ?? []).filter((fc) =>
      centers.some((c) => c.id === fc.id)
    );
  function firstCenterOf(formationId: string | undefined) {
    return formationId ? centersOfFormation(formationId)[0]?.id ?? "" : "";
  }

  const openAddModal = () => {
    setEditingClass(null);
    setFormData({
      name: "",
      formationId: formations.length > 0 ? formations[0].id : "",
      centerId: firstCenterOf(formations[0]?.id),
      capacity: "30",
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const openEditModal = (c: ClassDTO) => {
    setEditingClass(c);
    setFormData({
      name: c.name,
      formationId: c.formationId,
      centerId: c.centerId,
      capacity: c.capacity.toString(),
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;

    setIsSubmitting(true);
    try {
      if (editingClass) {
        await updateClass(editingClass.id, {
          name: formData.name,
          capacity: parseInt(formData.capacity, 10),
        });
        useUIStore.getState().showToast("Classe modifiée avec succès.", "success");
      } else {
        await createClass({
          name: formData.name,
          formationId: formData.formationId,
          centerId: formData.centerId,
          capacity: parseInt(formData.capacity, 10),
        });
        useUIStore.getState().showToast("Classe créée avec succès.", "success");
      }
      setIsModalOpen(false);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (reason: string) => {
    if (!classToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await deleteClass(classToDelete.id, reason);
      if (res?.pendingApproval) {
        useUIStore.getState().showToast(res.message ?? "Demande d'archivage envoyée à l'administrateur.", "success");
      } else {
        useUIStore.getState().showToast("Classe archivée avec succès.", "success");
      }
      setClassToDelete(null);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const formationOptions = formations.map((f) => ({ label: f.name, value: f.id }));
  const formationFilterOptions = [{ label: "Toutes les formations", value: "" }, ...formationOptions];
  const centerOptions = centers.map((c) => ({ label: c.name, value: c.id }));
  const creationCenterOptions = centersOfFormation(formData.formationId).map((c) => ({ label: c.name, value: c.id }));

  const filteredClasses = classes.filter((c) => {
    if (formationFilter && c.formationId !== formationFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const formationName = getFormationName(c.formationId).toLowerCase();
    return c.name.toLowerCase().includes(q) || formationName.includes(q);
  });

  return (
    <div className="space-y-6 pb-10">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Classes</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Ouvrez une classe pour consulter ses étudiants en cours.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 bg-primary text-primary-foreground h-9 px-4 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity shadow-sm whitespace-nowrap w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 flex-shrink-0" />
            Nouvelle classe
          </button>
        )}
      </div>

      {/* Barre de recherche, filtre formation & bascule Grille / Liste */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center flex-1">
          <div className="relative w-full md:w-80 xl:w-96">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Rechercher une classe ou formation..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-9 text-sm bg-card border border-border rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary hover:border-primary transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="w-full sm:w-56">
            <Select
              value={formationFilter}
              onChange={setFormationFilter}
              options={formationFilterOptions}
              placeholder="Toutes les formations"
            />
          </div>
        </div>

        <div
          role="group"
          aria-label="Mode d'affichage"
          className="inline-flex items-center self-start md:self-auto p-1 rounded-lg bg-card border border-border gap-0.5"
        >
          <button
            type="button"
            aria-label="Vue dossiers"
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
            className={cn(
              "inline-flex items-center justify-center w-8 h-7 rounded-md transition-colors",
              viewMode === "grid"
                ? "bg-primary-soft text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Vue liste"
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex items-center justify-center w-8 h-7 rounded-md transition-colors",
              viewMode === "list"
                ? "bg-primary-soft text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* État vide */}
      {!isLoading && filteredClasses.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center">
          <div className="flex justify-center mb-4 opacity-50">
            <FormationFolderIcon className="w-24 h-20" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">Aucune classe</h3>
          <p className="text-sm text-muted-foreground">
            {searchQuery || formationFilter
              ? "Aucune classe ne correspond à vos filtres."
              : "Il n’y a actuellement aucune classe enregistrée."}
          </p>
        </div>
      ) : viewMode === "grid" ? (
        /* Vue Dossiers (par défaut) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {isLoading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-card border border-border rounded-2xl p-6 flex flex-col items-center gap-4"
                >
                  <Skeleton className="w-[104px] h-[82px] rounded-xl" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              ))
            : filteredClasses.map((c) => {
                const studentsCount = c.activeStudentsCount ?? c.enrolledCount;
                const formationName = getFormationName(c.formationId);
                const centerName = getCenterName(c.centerId);
                const statusMeta = getClassStatusLabel(c.status);

                return (
                  <article
                    key={c.id}
                    className="group relative bg-card border border-border rounded-2xl px-5 pt-8 pb-6 flex flex-col items-center text-center transition-all duration-200 hover:border-primary hover:shadow-md focus-within:ring-2 focus-within:ring-primary"
                  >
                    {/* Statut en texte coloré pur */}
                    <span className={cn("absolute top-3.5 left-4 text-[11px] font-semibold", statusMeta.className)}>
                      {statusMeta.label}
                    </span>

                    {/* Actions secondaires au-dessus du stretched link */}
                    {canWrite && (
                      <div className="absolute top-2.5 right-2.5 z-10 action-dropdown-container">
                        <button
                          type="button"
                          aria-label={`Actions pour ${c.name}`}
                          aria-expanded={openDropdownId === c.id}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenDropdownId(openDropdownId === c.id ? null : c.id);
                          }}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {openDropdownId === c.id && (
                          <div className="absolute right-0 top-full mt-1 w-40 bg-card border border-border rounded-lg shadow-lg py-1 z-50 text-left">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                openEditModal(c);
                                setOpenDropdownId(null);
                              }}
                              className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                            >
                              <Edit className="w-4 h-4" /> Modifier
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setClassToDelete(c);
                                setOpenDropdownId(null);
                              }}
                              className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-rose-50 dark:hover:bg-rose-950/40 w-full text-left"
                            >
                              <Archive className="w-4 h-4" /> Archiver
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Icône dossier */}
                    <FormationFolderIcon inactive={c.status === "cloturee"} className="mb-3" />

                    {/* Nom de la classe (lien étendu sur toute la carte) */}
                    <h3 className="text-[15px] font-semibold text-foreground leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                      <Link
                        href={`/students?classId=${c.id}`}
                        className="after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {c.name}
                      </Link>
                    </h3>

                    {/* Compteur étudiants en cours / capacité */}
                    <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
                      {studentsCount} / {c.capacity} étudiant{studentsCount > 1 ? "s" : ""}
                    </p>

                    {/* Formation & centre */}
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-full">
                      {formationName}
                      {showMultipleCenters && centerName ? ` · ${centerName}` : ""}
                    </p>
                  </article>
                );
              })}
        </div>
      ) : (
        /* Vue Liste */
        <div className="bg-card border border-border rounded-xl shadow-none overflow-hidden">
          <div className={cn("overflow-x-auto min-h-[240px]", filteredClasses.length <= 2 && "pb-24")}>
            <table className="w-full min-w-[700px] xl:min-w-0 text-sm text-left border-collapse">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground text-xs font-medium">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Classe</th>
                  <th className="px-3 py-3 whitespace-nowrap">Formation</th>
                  <th className="px-3 py-3 whitespace-nowrap">Statut</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Étudiants en cours</th>
                  {canWrite && <th className="px-4 py-3 text-right w-16">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <TableSkeleton rows={5} columns={canWrite ? 5 : 4} />
                ) : (
                  filteredClasses.map((c, idx) => {
                    const studentsCount = c.activeStudentsCount ?? c.enrolledCount;
                    const centerName = getCenterName(c.centerId);
                    const statusMeta = getClassStatusLabel(c.status);

                    return (
                      <tr key={c.id} className="hover:bg-secondary/35 transition-colors">
                        <td className="px-4 py-3">
                          <Link
                            href={`/students?classId=${c.id}`}
                            className="font-semibold text-foreground hover:text-primary transition-colors"
                          >
                            {c.name}
                          </Link>
                          {showMultipleCenters && centerName && (
                            <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                              {centerName}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">{getFormationName(c.formationId)}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className={cn("text-xs font-semibold", statusMeta.className)}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          <span className="font-medium text-foreground">{studentsCount}</span>
                          <span className="text-muted-foreground"> / {c.capacity}</span>
                        </td>
                        {canWrite && (
                          <td className="px-4 py-3 text-right relative action-dropdown-container">
                            <button
                              type="button"
                              aria-label={`Actions pour ${c.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenDropdownId(openDropdownId === c.id ? null : c.id);
                              }}
                              className="p-1.5 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {openDropdownId === c.id && (
                              <div
                                className={cn(
                                  "absolute right-4 w-40 bg-card border border-border rounded-lg shadow-lg py-1 z-50 text-left",
                                  idx >= filteredClasses.length - 2 && filteredClasses.length > 2
                                    ? "bottom-full mb-1"
                                    : "top-full mt-1"
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditModal(c);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                                >
                                  <Edit className="w-4 h-4" /> Modifier
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setClassToDelete(c);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-rose-50 dark:hover:bg-rose-950/40 w-full text-left"
                                >
                                  <Archive className="w-4 h-4" /> Archiver
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modale Création / Édition */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title={editingClass ? "Modifier la classe" : "Créer une nouvelle classe"}
      >
        {!editingClass && missingPrereq ? (
          <PrerequisiteNotice
            issue={missingPrereq}
            onClose={() => setIsModalOpen(false)}
            className="border-0 p-2 bg-transparent"
          />
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2" noValidate data-live-form="true">
            <div className="space-y-2">
              <label className="text-sm font-medium">Nom de la classe</label>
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
                placeholder="Ex: Cohorte 2026 - A"
              />
              <FieldError message={validation.getError("name")} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Formation</label>
              <Select
                options={formationOptions}
                value={formData.formationId}
                onChange={(val) => {
                  setFormData({ ...formData, formationId: val, centerId: firstCenterOf(val) });
                  validation.markChanged("formationId");
                  validation.markChanged("centerId");
                }}
                onBlur={() => validation.markTouched("formationId")}
                validationState={validation.getState("formationId")}
                placeholder="Sélectionner une formation"
                disabled={!!editingClass}
              />
              <FieldError message={validation.getError("formationId")} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Centre</label>
              <Select
                options={editingClass ? centerOptions : creationCenterOptions}
                value={formData.centerId}
                onChange={(val) => {
                  setFormData({ ...formData, centerId: val });
                  validation.markChanged("centerId");
                }}
                onBlur={() => validation.markTouched("centerId")}
                validationState={validation.getState("centerId")}
                placeholder="Sélectionner un centre"
                disabled={!!editingClass}
              />
              <FieldError message={validation.getError("centerId")} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Capacité maximale</label>
              <input
                type="number"
                value={formData.capacity}
                onChange={(e) => {
                  setFormData({ ...formData, capacity: e.target.value });
                  validation.markDirty("capacity");
                }}
                {...validation.inputProps("capacity")}
                min={minCapacity}
                className={cn(
                  "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                  fieldStateClass(validation.getState("capacity")),
                  validation.getState("capacity") === "invalid" && "animate-shake"
                )}
              />
              {editingClass && editingClass.enrolledCount > 0 && (
                <p className="text-xs text-muted-foreground">
                  Minimum {editingClass.enrolledCount} place{editingClass.enrolledCount > 1 ? "s" : ""} occupée{editingClass.enrolledCount > 1 ? "s" : ""} actuellement.
                </p>
              )}
              <FieldError message={validation.getError("capacity")} />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium border border-border rounded-md hover:bg-secondary transition-colors"
              >
                Annuler
              </button>
              <LoadingButton
                type="submit"
                loading={isSubmitting}
                loadingText="Enregistrement..."
                className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90"
              >
                {editingClass ? "Enregistrer" : "Créer la classe"}
              </LoadingButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Modale Archivage */}
      <ArchiveConfirmModal
        isOpen={!!classToDelete}
        onClose={() => !isDeleting && setClassToDelete(null)}
        onConfirm={handleDelete}
        title={isAdmin ? "Archiver cette classe ?" : "Demander l'archivage"}
        itemName={classToDelete?.name ?? ""}
        isAdmin={isAdmin}
        isLoading={isDeleting}
      />
    </div>
  );
}

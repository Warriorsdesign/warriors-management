"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Edit,
  Search,
  X,
  Check,
  MoreHorizontal,
  Archive,
  Lock,
  LayoutGrid,
  List,
  Layers,
} from "lucide-react";
import { formatCurrency, cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { ArchiveConfirmModal } from "@/components/ui/archive-confirm-modal";
import { LoadingButton } from "@/components/ui/loading-button";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { Select } from "@/components/ui/select";
import { FieldError } from "@/components/ui/field-feedback";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { resolvePrerequisite } from "@/lib/business/prerequisites";
import {
  useFormations,
  createFormation,
  updateFormation,
  deleteFormation,
  renameFormationLevel,
} from "@/lib/hooks/useFormations";
import { useCenters } from "@/lib/hooks/useCenters";
import { useStudents } from "@/lib/hooks/useStudents";
import { useCan, useSession } from "@/lib/hooks/useSession";
import { FormationCentersField, defaultFormationCenters } from "@/components/formations/FormationCentersField";
import { FormationFolderIcon } from "@/components/formations/FormationFolderIcon";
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

function formatFolderMeta(studentsCount: number, classesCount: number): string {
  const sLabel = `${studentsCount} étudiant${studentsCount > 1 ? "s" : ""}`;
  const cLabel = `${classesCount} classe${classesCount > 1 ? "s" : ""}`;
  return `${sLabel} · ${cLabel}`;
}

export default function FormationsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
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
  const isAdmin = roles.includes("ADMIN");
  const [changeReason, setChangeReason] = useState("");
  const [changeReasonError, setChangeReasonError] = useState("");
  // Formation enseignée dans plusieurs centres : modification réservée aux administrateurs (contrôlé aussi côté API).
  const canEditFormation = (f: FormationDTO) => canWrite && (roles.includes("ADMIN") || !f.sharedAcrossCenters);
  // Non-administrateur n'ayant accès qu'à un centre : ce centre est imposé à ses formations.
  const isCenterLocked = !roles.includes("ADMIN") && centers.length === 1;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFormation, setEditingFormation] = useState<FormationDTO | null>(null);
  const [levelsFormationId, setLevelsFormationId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [formationToDelete, setFormationToDelete] = useState<FormationDTO | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // For inline level editing inside the Levels modal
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

  const levelsFormation = useMemo(
    () => formations.find((f) => f.id === levelsFormationId) ?? null,
    [formations, levelsFormationId]
  );

  // Effectifs de la formation dont la modale Niveaux est ouverte (chargement à la demande).
  const { data: levelStudents } = useStudents(
    levelsFormationId ? { formationId: [levelsFormationId], centerId: selectedCenterIds, pageSize: 100 } : null
  );

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as Element).closest(".action-dropdown-container")) return;
      setOpenDropdownId(null);
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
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
    setChangeReason("");
    setChangeReasonError("");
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

  const openLevelsModal = (f: FormationDTO) => {
    setEditingLevelId(null);
    setEditingLevelName("");
    setLevelsFormationId(f.id);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;

    const levelCount = formData.hasLevels && formData.levelCount ? parseInt(formData.levelCount, 10) : undefined;
    const costChanged = editingFormation !== null && parseInt(formData.totalCost, 10) !== editingFormation.totalCost;
    if (!isAdmin && costChanged && changeReason.trim().length < 3) {
      setChangeReasonError("Veuillez indiquer un motif (au moins 3 caractères) pour modifier le coût.");
      return;
    }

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
        ...(costChanged && changeReason.trim() ? { reason: changeReason.trim() } : {}),
      };
      if (editingFormation) {
        const res = await updateFormation(editingFormation.id, payload);
        if (res?.pendingApproval) {
          useUIStore.getState().showToast(res.message ?? "Demande envoyée à l'administrateur.", "success");
        } else {
          useUIStore.getState().showToast("Formation modifiée avec succès.", "success");
        }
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
      useUIStore.getState().showToast("Niveau renommé.", "success");
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    }
  };

  const handleDelete = async (reason: string) => {
    if (!formationToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await deleteFormation(formationToDelete.id, reason);
      if (res?.pendingApproval) {
        useUIStore.getState().showToast(res.message ?? "Demande d'archivage envoyée à l'administrateur.", "success");
      } else {
        useUIStore.getState().showToast("Formation archivée avec succès.", "success");
      }
      setFormationToDelete(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "FORMATION_HAS_CLASSES") {
        useUIStore.getState().showToast("Impossible d'archiver : des classes utilisent encore cette formation.", "error");
      } else {
        useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Formations</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Ouvrez une formation pour consulter ses étudiants en cours.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 bg-primary text-primary-foreground h-9 px-4 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity shadow-sm whitespace-nowrap w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 flex-shrink-0" />
            Créer une formation
          </button>
        )}
      </div>

      {/* Barre de recherche & bascule Grille / Liste */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative w-full md:w-80 xl:w-96">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Rechercher une formation..."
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

        <div
          role="group"
          aria-label="Mode d'affichage"
          className="inline-flex items-center self-start sm:self-auto p-1 rounded-lg bg-card border border-border gap-0.5"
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
      {!isLoading && formations.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center">
          <div className="flex justify-center mb-4 opacity-50">
            <FormationFolderIcon className="w-24 h-20" />
          </div>
          <h3 className="text-base font-semibold text-foreground mb-1">Aucune formation</h3>
          <p className="text-sm text-muted-foreground">
            {searchQuery
              ? "Aucune formation ne correspond à votre recherche."
              : "Il n’y a actuellement aucune formation enregistrée."}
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
            : formations.map((f) => {
                const studentsCount = f.activeStudentsCount ?? 0;
                const classesCount = f.classesCount ?? 0;
                const hasLevelsMenu = f.hasLevels && f.levels && f.levels.length > 0;
                const showMenu = canEditFormation(f) || hasLevelsMenu;

                return (
                  <article
                    key={f.id}
                    className="group relative bg-card border border-border rounded-2xl px-5 pt-7 pb-6 flex flex-col items-center text-center transition-all duration-200 hover:border-primary hover:shadow-md focus-within:ring-2 focus-within:ring-primary"
                  >
                    {/* Badge inactif discret */}
                    {f.status === "inactif" && (
                      <span className="absolute top-3.5 left-4 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Inactif
                      </span>
                    )}

                    {/* Actions secondaires au-dessus du stretched link */}
                    <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
                      {canWrite && !canEditFormation(f) && (
                        <span
                          className="relative inline-flex group/lock p-1.5 text-muted-foreground rounded-lg hover:bg-secondary"
                          aria-label="Formation partagée réservée aux administrateurs"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span className="pointer-events-none absolute right-0 top-full mt-1 w-60 rounded-lg border border-border bg-card px-3 py-2 text-left text-xs font-normal text-muted-foreground shadow-lg opacity-0 group-hover/lock:opacity-100 transition-opacity z-50">
                            Formation enseignée dans plusieurs centres : seul un administrateur peut la modifier ou la supprimer.
                          </span>
                        </span>
                      )}

                      {showMenu && (
                        <div className="relative action-dropdown-container">
                          <button
                            type="button"
                            aria-label={`Actions pour ${f.name}`}
                            aria-expanded={openDropdownId === f.id}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setOpenDropdownId(openDropdownId === f.id ? null : f.id);
                            }}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                          {openDropdownId === f.id && (
                            <div className="absolute right-0 top-full mt-1 w-44 bg-card border border-border rounded-lg shadow-lg py-1 z-50 text-left">
                              {canEditFormation(f) && (
                                <button
                                  type="button"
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
                              )}
                              {hasLevelsMenu && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    openLevelsModal(f);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                                >
                                  <Layers className="w-4 h-4" /> Niveaux ({f.levels.length})
                                </button>
                              )}
                              {canEditFormation(f) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setFormationToDelete(f);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-rose-50 dark:hover:bg-rose-950/40 w-full text-left"
                                >
                                  <Archive className="w-4 h-4" /> Archiver
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Icône dossier */}
                    <FormationFolderIcon inactive={f.status === "inactif"} className="mb-3" />

                    {/* Nom de la formation (lien étendu sur toute la carte) */}
                    <h3 className="text-[15px] font-semibold text-foreground leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                      <Link
                        href={`/students?formationId=${f.id}`}
                        className="after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {f.name}
                      </Link>
                    </h3>

                    {/* Compteurs : étudiants en cours · classes */}
                    <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
                      {formatFolderMeta(studentsCount, classesCount)}
                    </p>
                  </article>
                );
              })}
        </div>
      ) : (
        /* Vue Liste */
        <div className="bg-card border border-border rounded-xl shadow-none overflow-hidden">
          <div className={cn("overflow-x-auto min-h-[240px]", formations.length <= 2 && "pb-24")}>
            <table className="w-full min-w-[720px] xl:min-w-0 text-sm text-left border-collapse">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground text-xs font-medium">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Formation</th>
                  <th className="px-3 py-3 whitespace-nowrap">Étudiants en cours</th>
                  <th className="px-3 py-3 whitespace-nowrap">Classes</th>
                  <th className="px-3 py-3 whitespace-nowrap">Durée</th>
                  <th className="px-3 py-3 whitespace-nowrap">Frais</th>
                  <th className="px-3 py-3 whitespace-nowrap">Statut</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <TableSkeleton rows={5} columns={7} />
                ) : (
                  formations.map((f, idx) => {
                    const studentsCount = f.activeStudentsCount ?? 0;
                    const classesCount = f.classesCount ?? 0;
                    const hasLevelsMenu = f.hasLevels && f.levels && f.levels.length > 0;
                    const showMenu = canEditFormation(f) || hasLevelsMenu;

                    return (
                      <tr key={f.id} className="hover:bg-secondary/35 transition-colors">
                        <td className="px-4 py-3">
                          <Link
                            href={`/students?formationId=${f.id}`}
                            className="font-semibold text-foreground hover:text-primary transition-colors"
                          >
                            {f.name}
                          </Link>
                          <p className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                            {f.centers.map((c) => c.name).join(", ") || "-"}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-foreground font-medium tabular-nums whitespace-nowrap">
                          {studentsCount}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground tabular-nums whitespace-nowrap">
                          {classesCount}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">{f.duration} mois</td>
                        <td className="px-3 py-3 font-medium text-foreground tabular-nums whitespace-nowrap">
                          {formatCurrency(f.totalCost)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={cn(
                              "text-xs font-semibold",
                              f.status === "inactif"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            )}
                          >
                            {f.status === "inactif" ? "Inactif" : "Actif"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {canWrite && !canEditFormation(f) && (
                              <span className="relative inline-flex group/lock p-1.5 text-muted-foreground">
                                <Lock className="w-4 h-4" />
                                <span className="pointer-events-none absolute right-0 top-full mt-1 w-60 rounded-lg border border-border bg-card px-3 py-2 text-left text-xs font-normal text-muted-foreground shadow-lg opacity-0 group-hover/lock:opacity-100 transition-opacity z-50">
                                  Formation enseignée dans plusieurs centres : seul un administrateur peut la modifier ou la supprimer.
                                </span>
                              </span>
                            )}
                            {showMenu && (
                              <div className="relative inline-flex items-center action-dropdown-container">
                                <button
                                  type="button"
                                  aria-label={`Actions pour ${f.name}`}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setOpenDropdownId(openDropdownId === f.id ? null : f.id);
                                  }}
                                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                                {openDropdownId === f.id && (
                                  <div
                                    className={cn(
                                      "absolute right-0 w-44 bg-card border border-border rounded-lg shadow-lg py-1 z-50 text-left",
                                      idx >= formations.length - 2 && formations.length > 2
                                        ? "bottom-full mb-1"
                                        : "top-full mt-1"
                                    )}
                                  >
                                    {canEditFormation(f) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          openEditModal(f);
                                          setOpenDropdownId(null);
                                        }}
                                        className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                                      >
                                        <Edit className="w-4 h-4" /> Modifier
                                      </button>
                                    )}
                                    {hasLevelsMenu && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          openLevelsModal(f);
                                          setOpenDropdownId(null);
                                        }}
                                        className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                                      >
                                        <Layers className="w-4 h-4" /> Niveaux ({f.levels.length})
                                      </button>
                                    )}
                                    {canEditFormation(f) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFormationToDelete(f);
                                          setOpenDropdownId(null);
                                        }}
                                        className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-rose-50 dark:hover:bg-rose-950/40 w-full text-left"
                                      >
                                        <Archive className="w-4 h-4" /> Archiver
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modale Niveaux */}
      <Modal
        isOpen={!!levelsFormation}
        onClose={() => {
          setLevelsFormationId(null);
          setEditingLevelId(null);
        }}
        title={levelsFormation ? `Niveaux — ${levelsFormation.name}` : "Niveaux"}
      >
        {levelsFormation && (
          <div className="space-y-1 pt-1">
            {levelsFormation.levels.map((level) => {
              const enrolledCount = (levelStudents ?? []).filter((s) => s.currentLevel === level.id).length;

              return (
                <div
                  key={level.id}
                  className="flex items-center justify-between py-2.5 border-b border-border last:border-0 group"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    {editingLevelId === level.id ? (
                      <div className="flex items-center gap-2 w-full max-w-xs">
                        <input
                          type="text"
                          value={editingLevelName}
                          onChange={(e) => setEditingLevelName(e.target.value)}
                          className="flex-1 px-3 py-1 text-sm border border-border rounded-md focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary bg-background"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveLevelName(levelsFormation.id, level.id);
                            if (e.key === "Escape") setEditingLevelId(null);
                          }}
                        />
                        <button
                          type="button"
                          aria-label="Enregistrer le nom du niveau"
                          onClick={() => saveLevelName(levelsFormation.id, level.id)}
                          className="p-1.5 text-primary hover:bg-primary-soft rounded-md transition-colors"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Annuler"
                          onClick={() => setEditingLevelId(null)}
                          className="p-1.5 text-muted-foreground hover:bg-secondary rounded-md transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-medium text-foreground truncate">{level.name}</span>
                        {canEditFormation(levelsFormation) && (
                          <button
                            type="button"
                            aria-label={`Renommer ${level.name}`}
                            onClick={() => {
                              setEditingLevelId(level.id);
                              setEditingLevelName(level.name);
                            }}
                            className="p-1 text-muted-foreground hover:text-primary transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums whitespace-nowrap pl-3">
                    {enrolledCount} inscrit{enrolledCount > 1 ? "s" : ""}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Modale Création / Édition */}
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
                  { value: "inactif", label: "Inactif" },
                ]}
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                data-live-managed="true"
                checked={formData.hasLevels}
                onChange={(e) => {
                  setFormData({ ...formData, hasLevels: e.target.checked });
                  validation.markChanged("hasLevels");
                }}
                id="has_levels"
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
              />
              <label htmlFor="has_levels" className="text-sm font-medium">
                Cette formation a des niveaux (ex: Débutant, Avancé)
              </label>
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

            {!isAdmin && editingFormation && parseInt(formData.totalCost || "0", 10) !== editingFormation.totalCost && (
              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-medium text-foreground">
                  Motif du changement de coût <span className="text-rose-600">*</span>
                </label>
                <textarea
                  value={changeReason}
                  onChange={(e) => {
                    setChangeReason(e.target.value);
                    if (changeReasonError) setChangeReasonError("");
                  }}
                  rows={2}
                  placeholder="Expliquez la raison de la modification tarifaire..."
                  className="w-full p-2 border border-border rounded-md bg-background text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                {changeReasonError && <p className="text-xs text-rose-600 dark:text-rose-400">{changeReasonError}</p>}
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
              <LoadingButton
                type="submit"
                loading={isSubmitting}
                loadingText="Enregistrement..."
                className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:opacity-90"
              >
                {editingFormation ? "Enregistrer" : "Créer"}
              </LoadingButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Modale Archivage */}
      <ArchiveConfirmModal
        isOpen={!!formationToDelete}
        onClose={() => !isDeleting && setFormationToDelete(null)}
        onConfirm={handleDelete}
        title={isAdmin ? "Archiver cette formation ?" : "Demander l'archivage"}
        itemName={formationToDelete?.name ?? ""}
        isAdmin={isAdmin}
        isLoading={isDeleting}
      />
    </div>
  );
}

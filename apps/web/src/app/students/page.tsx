"use client"
import React, { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  CheckCircle2,
  X,
  MoreHorizontal,
  Edit,
  Trash2,
  FileSpreadsheet,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  RotateCcw,
  LayoutGrid,
  List,
  Printer,
  Loader2,
  Archive,
} from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";
import { Modal } from "@/components/ui/modal";
import { ArchiveConfirmModal } from "@/components/ui/archive-confirm-modal";
import { ReceiptModal } from "@/components/ui/receipt-modal";
import { LoadingButton } from "@/components/ui/loading-button";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-feedback";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { DatePicker } from "@/components/ui/date-picker";
import {
  useStudents,
  exportStudentsExcel,
  createStudent,
  updateStudent,
  deleteStudent,
} from "@/lib/hooks/useStudents";
import { useCenters } from "@/lib/hooks/useCenters";
import { useClasses } from "@/lib/hooks/useClasses";
import { useFormations } from "@/lib/hooks/useFormations";
import { resolvePrerequisite } from "@/lib/business/prerequisites";
import { useCan, useSession, useStudentFinanceLevel } from "@/lib/hooks/useSession";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import {
  fieldStateClass,
  useLiveValidation,
  validateContact,
  validatePositiveInt,
  validatePositiveNumber,
  validateRequired,
} from "@/lib/validation/liveField";
import type {
  PaymentDTO,
  StudentDetailDTO,
  StudentListItemDTO,
  StudentSortOption,
  StudentStatusCounts,
} from "@/lib/api/types";
import type { StudentStatus, InstallmentStatus, PaymentMethod, IntervalType, Gender } from "@/lib/types/enums";
import { formatCurrency, cn } from "@/lib/utils";
import Link from "next/link";
import { Select } from "@/components/ui/select";

type StatusTabKey = 'all' | 'en_cours' | 'formation_terminee' | 'suspendu' | 'abandonne';

function buildPaginationRange(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

function StudentsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const formationParam = searchParams.get("formationId");
  const classParam = searchParams.get("classId");

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery);
  const [selectedFormations, setSelectedFormations] = useState<string[]>(() =>
    formationParam ? [formationParam] : []
  );
  const [selectedClasses, setSelectedClasses] = useState<string[]>(() =>
    classParam ? [classParam] : []
  );
  const [activeTab, setActiveTab] = useState<StatusTabKey>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<InstallmentStatus | ''>('');
  const [sortBy, setSortBy] = useState<StudentSortOption>('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [isExporting, setIsExporting] = useState(false);

  React.useEffect(() => {
    if (formationParam) {
      setSelectedFormations([formationParam]);
    }
  }, [formationParam]);

  React.useEffect(() => {
    if (classParam) {
      setSelectedClasses([classParam]);
    }
  }, [classParam]);

  const selectedCenterIds = useUIStore((state) => state.selectedCenterIds);

  const activeStatuses = useMemo(
    () => (activeTab === 'all' ? [] : [activeTab]),
    [activeTab],
  );

  const { data: currentStudents, meta, isLoading } = useStudents({
    search: debouncedSearch,
    formationId: selectedFormations,
    classId: selectedClasses,
    status: activeStatuses,
    centerId: selectedCenterIds,
    paymentStatus: paymentStatusFilter,
    sort: sortBy,
    page: currentPage,
    pageSize: itemsPerPage,
  });
  const { centers, isLoading: isCentersLoading } = useCenters();
  const { classes, isLoading: isClassesLoading } = useClasses();
  const { formations, isLoading: isFormationsLoading } = useFormations();
  const openClassesCount = classes.filter((c) => c.status === "ouverte").length;
  const missingPrereq = resolvePrerequisite("student", {
    isLoading: isCentersLoading || isFormationsLoading || isClassesLoading,
    centers: centers.length,
    formations: formations.length,
    classes: classes.length,
    openClasses: openClassesCount,
  });
  const canWrite = useCan("students", "write");
  const { organization, roles } = useSession();
  const isAdmin = roles.includes("ADMIN");
  // Colonnes financières selon le rôle : statut seul, ou statut + progression / reste à payer.
  const financeLevel = useStudentFinanceLevel();
  const showPaymentStatus = financeLevel !== "none";
  const showRemaining = financeLevel === "full";
  const showMultipleCenters = centers.length > 1;
  const columnCount = 4 + (showRemaining ? 1 : 0) + (showPaymentStatus ? 1 : 0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentListItemDTO | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<StudentListItemDTO | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [loadingReceiptStudentId, setLoadingReceiptStudentId] = useState<string | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<{
    student: StudentDetailDTO;
    payment: PaymentDTO;
    center: { name: string; address?: string | null } | null;
  } | null>(null);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    gender: 'Male' as Gender,
    contact: '',
    formationId: '',
    classId: '',
    currentLevel: '',
    enrollmentDate: new Date().toISOString().split('T')[0],
    registrationFee: '',
    paymentMethod: 'Espèces' as PaymentMethod,
    installmentsCount: '3',
    installmentInterval: '1_mois' as IntervalType,
  });

  const selectedClassForValidation = classes.find(c => c.id === formData.classId);
  const selectedFormationForValidation = formations.find(f => f.id === selectedClassForValidation?.formationId);
  const maxFeeForValidation = selectedFormationForValidation?.totalCost;

  const formRules = useMemo(
    () => ({
      firstName: (v: string) => validateRequired(v, "Veuillez renseigner le prénom."),
      lastName: (v: string) => validateRequired(v, "Veuillez renseigner le nom."),
      contact: (v: string) => validateContact(v, { requiredMessage: "Veuillez renseigner le contact." }),
      formationId: (v: string) => validateRequired(v, "Veuillez sélectionner une formation."),
      classId: (v: string) => validateRequired(v, "Veuillez sélectionner une classe."),
      enrollmentDate: (v: string) => validateRequired(v, "La date d'inscription est requise."),
      registrationFee: (v: string) =>
        editingStudent
          ? ""
          : validatePositiveNumber(v, {
            max: maxFeeForValidation && maxFeeForValidation > 0 ? maxFeeForValidation : undefined,
            requiredMessage: "Veuillez renseigner les frais d'inscription.",
            invalidMessage: "Montant invalide.",
            maxMessage: "Supérieur au coût de la formation.",
          }),
      installmentsCount: (v: string) =>
        editingStudent
          ? ""
          : validatePositiveInt(v, {
            requiredMessage: "Veuillez renseigner le nombre d'échéances.",
            invalidMessage: "Nombre invalide (1 à 12).",
          }),
    }),
    [editingStudent, maxFeeForValidation]
  );
  const validation = useLiveValidation(formData, formRules);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as Element).closest('.action-dropdown-container')) return;
      setOpenDropdownId(null);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, selectedFormations, selectedClasses, activeTab, paymentStatusFilter, sortBy, selectedCenterIds, itemsPerPage]);

  const getStudentStatusBadge = (status: string) => {
    switch (status) {
      case "en_cours":
      case "nouvel_inscrit":
      case "reinscrit":
      case "niveau_terminee":
        return <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">En cours</span>;
      case "formation_terminee":
        return <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 whitespace-nowrap">Terminé</span>;
      case "suspendu":
        return <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">Suspendu</span>;
      case "abandonne":
        return <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">Abandonné</span>;
      default:
        return <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">{status}</span>;
    }
  };

  const getPaymentStatusBadge = (status: string) => {
    switch (status) {
      case "en_retard":
        return <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">En retard</span>;
      case "solde":
        return <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">Soldé</span>;
      case "a_jour":
        return <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">À jour</span>;
      case "suspendu":
        return <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">Suspendu</span>;
      case "abandonne":
        return <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">Abandonné</span>;
      default:
        return null;
    }
  };

  const statusCounts: StudentStatusCounts = meta?.statusCounts ?? {
    all: 0,
    en_cours: 0,
    formation_terminee: 0,
    suspendu: 0,
    abandonne: 0,
  };

  const statusTabs = useMemo(
    () => [
      { key: 'all' as StatusTabKey, label: 'Tous', count: statusCounts.all },
      { key: 'en_cours' as StatusTabKey, label: 'En cours', count: statusCounts.en_cours },
      { key: 'formation_terminee' as StatusTabKey, label: 'Terminés', count: statusCounts.formation_terminee },
      { key: 'suspendu' as StatusTabKey, label: 'Suspendus', count: statusCounts.suspendu },
      { key: 'abandonne' as StatusTabKey, label: 'Abandonnés', count: statusCounts.abandonne },
    ],
    [statusCounts],
  );

  const totalItems = meta?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const paginationItems = useMemo(
    () => buildPaginationRange(currentPage, totalPages),
    [currentPage, totalPages],
  );
  const rangeStart = totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const rangeEnd = Math.min(totalItems, currentPage * itemsPerPage);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handlePrintLastReceipt = async (student: StudentListItemDTO) => {
    if (loadingReceiptStudentId) return;
    setLoadingReceiptStudentId(student.id);
    try {
      const detail = await apiFetch<StudentDetailDTO>(`/api/students/${student.id}`);
      const lastPayment = detail.payments?.[0];
      if (!lastPayment) {
        useUIStore.getState().showToast("Cet étudiant n'a encore aucun paiement enregistré.", "error");
        return;
      }
      setReceiptTarget({
        student: detail,
        payment: lastPayment,
        center: detail.classGroup?.center ?? null,
      });
    } catch (err) {
      useUIStore.getState().showToast(
        err instanceof ApiClientError ? err.message : "Impossible de charger le reçu.",
        "error",
      );
    } finally {
      setLoadingReceiptStudentId(null);
    }
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportStudentsExcel({
        search: debouncedSearch,
        formationId: selectedFormations,
        classId: selectedClasses,
        status: activeStatuses,
        centerId: selectedCenterIds,
        paymentStatus: paymentStatusFilter,
        sort: sortBy,
      });
      useUIStore.getState().showToast("Export Excel téléchargé.", "success");
    } catch (err) {
      useUIStore.getState().showToast(
        err instanceof ApiClientError ? err.message : "Impossible d'exporter la liste.",
        "error",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    selectedFormations.length > 0 ||
    selectedClasses.length > 0 ||
    activeTab !== 'all' ||
    paymentStatusFilter !== '';

  const clearClassFilter = () => {
    setSelectedClasses([]);
    if (classParam) {
      router.replace(formationParam ? `/students?formationId=${formationParam}` : "/students");
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedFormations([]);
    setSelectedClasses([]);
    setActiveTab('all');
    setPaymentStatusFilter('');
    setSortBy('newest');
    setCurrentPage(1);
    if (formationParam || classParam) {
      router.replace("/students");
    }
  };

  // Stashe l'ordre des ids de la page courante pour la navigation Précédent/Suivant
  // sur la fiche étudiant (scopée à cette page de résultats, pas au dataset entier).
  const stashNavContext = () => {
    try {
      sessionStorage.setItem('students_nav_context', JSON.stringify({ ids: currentStudents.map(s => s.id) }));
    } catch {
      // sessionStorage indisponible (navigation privée, etc.) - pas bloquant
    }
  };

  const resetForm = () => {
    setFormData({
      firstName: '',
      lastName: '',
      gender: 'Male',
      contact: '',
      formationId: '',
      classId: '',
      currentLevel: '',
      enrollmentDate: new Date().toISOString().split('T')[0],
      registrationFee: '',
      paymentMethod: 'Espèces',
      installmentsCount: '3',
      installmentInterval: '1_mois',
    });
    validation.reset();
  };

  const openAddModal = () => {
    setEditingStudent(null);
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (student: StudentListItemDTO) => {
    setEditingStudent(student);
    const classGroup = classes.find(c => c.id === student.classId);
    setFormData({
      firstName: student.firstName,
      lastName: student.lastName,
      gender: student.gender,
      contact: student.contact || "",
      formationId: classGroup ? classGroup.formationId : "",
      classId: student.classId,
      currentLevel: student.currentLevel || "",
      enrollmentDate: student.enrollmentDate.split('T')[0],
      registrationFee: '',
      paymentMethod: 'Espèces',
      installmentsCount: '3',
      installmentInterval: '1_mois',
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validation.validateAll()) return;

    setIsSubmitting(true);
    try {
      if (editingStudent) {
        await updateStudent(editingStudent.id, {
          firstName: formData.firstName,
          lastName: formData.lastName,
          contact: formData.contact,
          classId: formData.classId,
          enrollmentDate: formData.enrollmentDate,
        });
        useUIStore.getState().showToast("Étudiant modifié avec succès.", "success");
      } else {
        await createStudent({
          firstName: formData.firstName,
          lastName: formData.lastName,
          gender: formData.gender,
          contact: formData.contact,
          classId: formData.classId,
          currentLevel: formData.currentLevel || undefined,
          enrollmentDate: formData.enrollmentDate,
          registrationFee: parseInt(formData.registrationFee, 10) || 0,
          paymentMethod: formData.paymentMethod,
          installmentsCount: parseInt(formData.installmentsCount, 10) || 0,
          installmentInterval: formData.installmentInterval,
        });
        useUIStore.getState().showToast("Étudiant ajouté avec succès.", "success");
      }
      setIsModalOpen(false);
      resetForm();
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (reason: string) => {
    if (!studentToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await deleteStudent(studentToDelete.id, reason);
      if (res?.pendingApproval) {
        useUIStore.getState().showToast(res.message ?? "Demande d'archivage envoyée à l'administrateur.", "success");
      } else {
        useUIStore.getState().showToast("Étudiant archivé avec succès.", "success");
      }
      setStudentToDelete(null);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const formationOptions = formations.map(f => ({ label: f.name, value: f.id }));
  const paymentFilterOptions = [
    { label: "Tous les paiements", value: "" },
    { label: "En retard", value: "en_retard" },
    { label: "À jour", value: "a_jour" },
    { label: "Soldé", value: "solde" },
    { label: "Suspendu", value: "suspendu" },
    { label: "Abandonné", value: "abandonne" },
  ];
  const sortOptions = useMemo(() => {
    const opts: { label: string; value: StudentSortOption }[] = [
      { label: "Plus récents", value: "newest" },
      { label: "Nom (A → Z)", value: "name_asc" },
      { label: "Nom (Z → A)", value: "name_desc" },
    ];
    if (showRemaining) {
      opts.push({ label: "Reste à payer", value: "remaining_desc" });
    }
    return opts;
  }, [showRemaining]);
  const pageSizeOptions = [
    { label: "10", value: "10" },
    { label: "20", value: "20" },
    { label: "50", value: "50" },
  ];

  const selectedClassForForm = classes.find(c => c.id === formData.classId);
  const selectedFormationForForm = formations.find(f => f.id === selectedClassForForm?.formationId);
  const totalCost = selectedFormationForForm?.totalCost || 0;
  const registrationFeeNum = parseInt(formData.registrationFee) || 0;
  const remainingAmount = Math.max(0, totalCost - registrationFeeNum);

  return (
    <div className="space-y-5 pb-10">
      {/* En-tête de page */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Étudiants</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {showPaymentStatus && (meta?.lateCount ?? 0) > 0 ? (
              <>
                <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                  {meta!.lateCount} étudiant{meta!.lateCount! > 1 ? "s" : ""}
                </span>{" "}
                en retard de paiement actuellement
              </>
            ) : (
              "Gérez les inscriptions, les parcours et le suivi des apprenants"
            )}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <LoadingButton
            type="button"
            onClick={handleExportExcel}
            loading={isExporting}
            loadingText="Export..."
            icon={<FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />}
            className="bg-card border border-border text-foreground h-9 px-3.5 rounded-lg text-sm font-medium hover:bg-secondary whitespace-nowrap"
          >
            Exporter Excel
          </LoadingButton>
          {canWrite && (
            <button
              type="button"
              onClick={openAddModal}
              className="flex justify-center items-center gap-2 bg-primary text-primary-foreground h-9 px-4 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Plus className="w-4 h-4 flex-shrink-0" />
              Nouvel étudiant
            </button>
          )}
        </div>
      </div>

      {/* Carte unifiée : Onglets + Barre d'outils (+ Tableau & Pagination en vue Liste) */}
      <Card className="relative z-20 shadow-none rounded-xl border-border bg-card">
        {/* Filtres de statut (contrôle segmenté) */}
        <div className="px-4 py-3 border-b border-border bg-card overflow-x-auto rounded-t-xl">
          <div
            role="tablist"
            aria-label="Filtrer par statut d'étudiant"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-secondary/70 dark:bg-secondary/40 border border-border/70"
          >
            {statusTabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "flex-none flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isActive
                      ? "bg-card text-foreground shadow-sm border-border/80 font-semibold"
                      : "text-muted-foreground border-transparent hover:text-foreground hover:bg-card/50 font-medium"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[11px] font-semibold tabular-nums leading-none",
                      isActive
                        ? "bg-primary-soft text-primary"
                        : "bg-background/70 text-muted-foreground"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Barre d'outils intégrée */}
        <div
          className={cn(
            "px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-card",
            viewMode === "list" ? "border-b border-border" : "rounded-b-xl"
          )}
        >
          <div className="relative w-full xl:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Rechercher un étudiant (nom, matricule)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-9 text-sm bg-background border border-border rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary hover:border-primary transition-colors"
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

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
            {selectedClasses.map((cid) => {
              const cls = classes.find((c) => c.id === cid);
              return (
                <span
                  key={cid}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary-soft text-primary text-xs font-medium whitespace-nowrap"
                >
                  <span>Classe : {cls?.name ?? "..."}</span>
                  <button
                    type="button"
                    aria-label="Retirer le filtre de classe"
                    onClick={clearClassFilter}
                    className="p-0.5 rounded hover:bg-background/50 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              );
            })}
            <MultiSelect
              label="Formations"
              icon={<BookOpen className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
              options={formationOptions}
              selectedValues={selectedFormations}
              onChange={setSelectedFormations}
              className="w-full sm:w-44"
              buttonClassName="rounded-lg"
            />
            {showPaymentStatus && (
              <div className="w-full sm:w-44">
                <Select
                  value={paymentStatusFilter}
                  onChange={(val) => setPaymentStatusFilter(val as InstallmentStatus | '')}
                  options={paymentFilterOptions}
                  placeholder="Paiement"
                  className="w-full"
                />
              </div>
            )}
            <div className="w-full sm:w-40">
              <Select
                value={sortBy}
                onChange={(val) => setSortBy(val as StudentSortOption)}
                options={sortOptions}
                placeholder="Trier par"
                className="w-full"
              />
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Réinitialiser
              </button>
            )}
            <div
              role="group"
              aria-label="Mode d'affichage"
              className="inline-flex items-center self-start sm:self-auto p-1 rounded-lg bg-background border border-border gap-0.5 h-9"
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
        </div>

        {/* En vue Liste, le tableau reste dans la carte unifiée */}
        {viewMode === "list" && (
          <div
            tabIndex={0}
            role="region"
            aria-label="Liste des étudiants"
            className={cn(
              "overflow-x-auto min-h-[320px]",
              currentStudents.length > 0 && currentStudents.length <= 2 && "pb-24"
            )}
          >
            <table className="w-full min-w-[820px] xl:min-w-0 text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground text-xs font-medium">
                  <th scope="col" className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">Étudiant</th>
                  <th scope="col" className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">Formation & Classe</th>
                  {showRemaining && <th scope="col" className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">Progression</th>}
                  <th scope="col" className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">Statut</th>
                  {showPaymentStatus && <th scope="col" className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">Paiement</th>}
                  <th scope="col" className="px-3 py-3 first:pl-4 last:pr-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <TableSkeleton rows={6} columns={columnCount} />
                ) : currentStudents.length === 0 ? (
                  <tr>
                    <td colSpan={columnCount} className="px-4 py-12 text-center">
                      <p className="text-sm font-medium text-foreground">Aucun étudiant trouvé.</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {hasActiveFilters
                          ? "Essayez de modifier ou réinitialiser vos filtres."
                          : "Ajoutez votre premier étudiant pour commencer."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  currentStudents.map((student, idx) => {
                    const classGroup = classes.find(c => c.id === student.classId);
                    const formation = formations.find(f => f.id === classGroup?.formationId);
                    const formationLabel = student.formationName ?? formation?.name ?? "—";
                    const classLabel = student.className ?? classGroup?.name ?? "—";
                    const totalAmount = student.schedule?.totalAmount ?? 0;
                    const paidAmount = student.schedule?.paidAmount ?? 0;
                    const remainingAmt = student.schedule?.remainingAmount ?? 0;
                    const progressPct = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
                    const scheduleStatus = student.schedule?.status;
                    const barColorClass =
                      scheduleStatus === "solde"
                        ? "bg-emerald-500"
                        : scheduleStatus === "en_retard" || scheduleStatus === "abandonne"
                          ? "bg-rose-500"
                          : scheduleStatus === "suspendu"
                            ? "bg-amber-500"
                            : "bg-primary";

                    return (
                      <tr key={student.id} className="hover:bg-secondary/35 transition-colors group">
                        <td className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">
                          <Link
                            href={`/students/${student.id}`}
                            onClick={stashNavContext}
                            className="flex items-center gap-2.5 group/link"
                          >
                            <div className="w-8 h-8 flex-shrink-0 rounded-full bg-primary-soft text-primary flex items-center justify-center font-bold text-xs uppercase">
                              {student.firstName.charAt(0)}{student.lastName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground leading-tight group-hover/link:text-primary transition-colors max-w-[170px] xl:max-w-[220px] truncate">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums max-w-[170px] xl:max-w-[220px] truncate">
                                {student.matricule}
                                {student.contact ? ` · ${student.contact}` : ""}
                              </p>
                            </div>
                          </Link>
                        </td>

                        <td className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">
                          <p className="font-medium text-foreground leading-tight max-w-[160px] xl:max-w-[220px] truncate">
                            {formationLabel}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[160px] xl:max-w-[220px] truncate">
                            {classLabel}
                            {showMultipleCenters && student.centerName ? ` · ${student.centerName}` : ""}
                          </p>
                        </td>

                        {showRemaining && (
                          <td className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">
                            {student.schedule && student.schedule.totalAmount !== undefined ? (
                              <div className="w-28 xl:w-36">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                                    <div
                                      className={cn("h-full rounded-full transition-all", barColorClass)}
                                      style={{ width: `${progressPct}%` }}
                                    />
                                  </div>
                                  <span className="text-xs font-semibold text-foreground tabular-nums w-8 text-right">
                                    {progressPct}%
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1 tabular-nums truncate">
                                  {remainingAmt <= 0
                                    ? "Intégralement soldé"
                                    : `Reste ${formatCurrency(remainingAmt)}`}
                                </p>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        )}

                        <td className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">
                          {getStudentStatusBadge(student.currentStatus)}
                        </td>

                        {showPaymentStatus && (
                          <td className="px-3 py-3 first:pl-4 last:pr-4 whitespace-nowrap">
                            {student.schedule ? (
                              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                {getPaymentStatusBadge(student.schedule.status)}
                                {showRemaining && totalAmount > 0 && (
                                  <span className="text-xs text-muted-foreground tabular-nums">
                                    · {formatCurrency(paidAmount)}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        )}

                        <td className="px-3 py-3 first:pl-4 last:pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Link
                              href={`/students/${student.id}`}
                              onClick={stashNavContext}
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:border-primary hover:text-primary hover:bg-primary-soft transition-colors whitespace-nowrap"
                            >
                              Voir la fiche
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>

                            {canWrite && (
                              <div className="relative inline-flex items-center action-dropdown-container">
                                <button
                                  type="button"
                                  aria-label="Autres actions"
                                  aria-expanded={openDropdownId === student.id}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setOpenDropdownId(openDropdownId === student.id ? null : student.id);
                                  }}
                                  className="action-dropdown-trigger p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                                {openDropdownId === student.id && (
                                  <div
                                    className={cn(
                                      "absolute right-0 w-36 bg-card border border-border rounded-lg shadow-lg py-1 z-50",
                                      idx >= currentStudents.length - 2 && currentStudents.length > 2
                                        ? "bottom-full mb-1"
                                        : "top-full mt-1"
                                    )}
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        openEditModal(student);
                                        setOpenDropdownId(null);
                                      }}
                                      className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                                    >
                                      <Edit className="w-4 h-4" /> Modifier
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setStudentToDelete(student);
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
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pied de pagination (intégré à la carte en vue Liste) */}
        {viewMode === "list" && (
          <div className="border-t border-border px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 bg-muted/20 rounded-b-xl">
            <nav aria-label="Pagination" className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Page précédente"
                onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {paginationItems.map((item, index) =>
                item === 'ellipsis' ? (
                  <span key={`ellipsis-${index}`} className="w-8 h-8 flex items-center justify-center text-xs text-muted-foreground select-none">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    aria-current={currentPage === item ? "page" : undefined}
                    onClick={() => handlePageChange(item)}
                    className={cn(
                      "w-8 h-8 flex items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors",
                      currentPage === item
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                    )}
                  >
                    {item}
                  </button>
                )
              )}
              <button
                type="button"
                aria-label="Page suivante"
                onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages || totalItems === 0}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </nav>

            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span>Afficher</span>
                <div className="w-[74px]">
                  <Select
                    value={String(itemsPerPage)}
                    onChange={(val) => setItemsPerPage(Number(val))}
                    options={pageSizeOptions}
                    menuPlacement="top"
                  />
                </div>
                <span>par page</span>
              </div>
              <span className="h-4 w-px bg-border hidden sm:inline-block" aria-hidden="true" />
              <span className="tabular-nums whitespace-nowrap">
                <span className="font-medium text-foreground">{rangeStart} – {rangeEnd}</span> sur{" "}
                <span className="font-medium text-foreground">{totalItems}</span>
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Grille de cartes détachée sur le fond de page (vue Grille) */}
      {viewMode === "grid" && (
        <>
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-border bg-card shadow-sm p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-5 w-5 rounded" />
                  </div>
                  <div className="flex items-center gap-3.5">
                    <Skeleton className="w-11 h-11 rounded-full flex-shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ))}
            </div>
          ) : currentStudents.length === 0 ? (
            <Card className="shadow-none rounded-xl border-border bg-card p-12 text-center">
              <p className="text-sm font-medium text-foreground">Aucun étudiant trouvé.</p>
              <p className="text-xs text-muted-foreground mt-1">
                {hasActiveFilters
                  ? "Essayez de modifier ou réinitialiser vos filtres."
                  : "Ajoutez votre premier étudiant pour commencer."}
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
              {currentStudents.map((student) => {
                const classGroup = classes.find((c) => c.id === student.classId);
                const formation = formations.find((f) => f.id === classGroup?.formationId);
                const formationLabel = student.formationName ?? formation?.name ?? "—";
                const classLabel = student.className ?? classGroup?.name ?? "—";
                const totalAmount = student.schedule?.totalAmount ?? 0;
                const paidAmount = student.schedule?.paidAmount ?? 0;
                const remainingAmt = student.schedule?.remainingAmount ?? 0;
                const progressPct = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
                const scheduleStatus = student.schedule?.status;
                const barColorClass =
                  scheduleStatus === "solde"
                    ? "bg-emerald-500"
                    : scheduleStatus === "en_retard" || scheduleStatus === "abandonne"
                      ? "bg-rose-500"
                      : scheduleStatus === "suspendu"
                        ? "bg-amber-500"
                        : "bg-primary";

                return (
                  <article
                    key={student.id}
                    className="group relative flex flex-col gap-3.5 rounded-2xl border border-border bg-card shadow-sm p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:shadow-md focus-within:ring-2 focus-within:ring-primary"
                  >
                    {/* Haut de carte : statut + actions */}
                    <div className="flex items-center justify-between gap-2 min-h-[24px]">
                      {getStudentStatusBadge(student.currentStatus)}
                      <div className="relative z-10 flex items-center gap-0.5">
                        {showRemaining && (
                          <div className="relative group/receipt">
                            <button
                              type="button"
                              aria-label={`Imprimer le reçu du dernier paiement de ${student.firstName} ${student.lastName}`}
                              disabled={loadingReceiptStudentId === student.id}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void handlePrintLastReceipt(student);
                              }}
                              className="p-1 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary-soft transition-colors disabled:opacity-60 disabled:pointer-events-none"
                            >
                              {loadingReceiptStudentId === student.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <Printer className="w-4 h-4" />
                              )}
                            </button>
                            <span className="pointer-events-none absolute right-0 top-full mt-1.5 rounded-md bg-gray-900 dark:bg-card dark:border dark:border-border px-2 py-1 text-[11px] font-medium text-white dark:text-foreground whitespace-nowrap shadow-md opacity-0 group-hover/receipt:opacity-100 transition-opacity z-50">
                              Reçu du dernier paiement
                            </span>
                          </div>
                        )}
                        {canWrite && (
                          <div className="relative action-dropdown-container">
                            <button
                              type="button"
                              aria-label={`Autres actions pour ${student.firstName} ${student.lastName}`}
                              aria-expanded={openDropdownId === student.id}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenDropdownId(openDropdownId === student.id ? null : student.id);
                              }}
                              className="action-dropdown-trigger p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                            {openDropdownId === student.id && (
                              <div className="absolute right-0 top-full mt-1 w-36 bg-card border border-border rounded-lg shadow-lg py-1 z-50">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    openEditModal(student);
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
                                    setStudentToDelete(student);
                                    setOpenDropdownId(null);
                                  }}
                                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-rose-50 dark:hover:bg-rose-950/40 w-full text-left"
                                >
                                  <Trash2 className="w-4 h-4" /> Supprimer
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Identité */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 flex-shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm uppercase shadow-sm">
                        {student.firstName.charAt(0)}{student.lastName.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-[15px] text-foreground leading-tight truncate group-hover:text-primary transition-colors">
                          <Link
                            href={`/students/${student.id}`}
                            onClick={stashNavContext}
                            className="after:absolute after:inset-0 focus-visible:outline-none"
                          >
                            {student.firstName} {student.lastName}
                          </Link>
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5 tabular-nums truncate">
                          {student.matricule}
                        </p>
                      </div>
                    </div>

                    {/* Bloc Formation & Classe */}
                    <div className="rounded-xl bg-muted/40 border border-border/60 px-3.5 py-2.5">
                      <p className="text-xs font-semibold text-foreground truncate">{formationLabel}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        {classLabel}
                        {showMultipleCenters && student.centerName ? ` · ${student.centerName}` : ""}
                      </p>
                    </div>

                    {/* Suivi financier */}
                    {showRemaining && student.schedule && student.schedule.totalAmount !== undefined ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          {getPaymentStatusBadge(student.schedule.status)}
                          <span className="font-semibold text-foreground tabular-nums">{progressPct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                          <div
                            className={cn("h-full rounded-full transition-all", barColorClass)}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
                          <span className="truncate">
                            {totalAmount > 0 ? `Payé ${formatCurrency(paidAmount)}` : "—"}
                          </span>
                          <span className="truncate font-semibold text-foreground">
                            {remainingAmt <= 0 ? "Soldé" : `Reste ${formatCurrency(remainingAmt)}`}
                          </span>
                        </div>
                      </div>
                    ) : showPaymentStatus && student.schedule ? (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Paiement</span>
                        {getPaymentStatusBadge(student.schedule.status)}
                      </div>
                    ) : null}

                    {/* Pied de carte */}
                    <div className="mt-auto pt-3 border-t border-border flex items-center justify-between text-xs font-semibold text-muted-foreground group-hover:text-primary transition-colors">
                      <span>Voir la fiche</span>
                      <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination dans sa propre carte */}
          <Card className="relative z-10 shadow-none rounded-xl border-border bg-card">
            <div className="px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 bg-card rounded-xl">
              <nav aria-label="Pagination" className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Page précédente"
                  onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {paginationItems.map((item, index) =>
                  item === 'ellipsis' ? (
                    <span key={`ellipsis-grid-${index}`} className="w-8 h-8 flex items-center justify-center text-xs text-muted-foreground select-none">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      aria-current={currentPage === item ? "page" : undefined}
                      onClick={() => handlePageChange(item)}
                      className={cn(
                        "w-8 h-8 flex items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors",
                        currentPage === item
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                      )}
                    >
                      {item}
                    </button>
                  )
                )}
                <button
                  type="button"
                  aria-label="Page suivante"
                  onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages || totalItems === 0}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </nav>

              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span>Afficher</span>
                  <div className="w-[74px]">
                    <Select
                      value={String(itemsPerPage)}
                      onChange={(val) => setItemsPerPage(Number(val))}
                      options={pageSizeOptions}
                      menuPlacement="top"
                    />
                  </div>
                  <span>par page</span>
                </div>
                <span className="h-4 w-px bg-border hidden sm:inline-block" aria-hidden="true" />
                <span className="tabular-nums whitespace-nowrap">
                  <span className="font-medium text-foreground">{rangeStart} – {rangeEnd}</span> sur{" "}
                  <span className="font-medium text-foreground">{totalItems}</span>
                </span>
              </div>
            </div>
          </Card>
        </>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title={editingStudent ? "Modifier l'étudiant" : "Ajouter un étudiant"}
      >
        {!editingStudent && missingPrereq ? (
          <PrerequisiteNotice
            issue={missingPrereq}
            onClose={() => setIsModalOpen(false)}
            className="border-0 p-2 bg-transparent"
          />
        ) : (
          <form className="space-y-6" onSubmit={handleFormSubmit} noValidate data-live-form="true">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-primary font-medium text-sm pb-2 border-b border-border">
                <CheckCircle2 className="w-4 h-4" />
                Informations générales
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Prénom</label>
                  <input
                    type="text"
                    value={formData.firstName}
                    onChange={(e) => {
                      setFormData({ ...formData, firstName: e.target.value });
                      validation.markDirty("firstName");
                    }}
                    {...validation.inputProps("firstName")}
                    className={cn(
                      "w-full bg-background border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 transition-all",
                      fieldStateClass(validation.getState("firstName")),
                      validation.getState("firstName") === "invalid" && "animate-shake"
                    )}
                    placeholder="Ex: Paul"
                  />
                  <FieldError message={validation.getError("firstName")} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Nom</label>
                  <input
                    type="text"
                    value={formData.lastName}
                    onChange={(e) => {
                      setFormData({ ...formData, lastName: e.target.value });
                      validation.markDirty("lastName");
                    }}
                    {...validation.inputProps("lastName")}
                    className={cn(
                      "w-full bg-background border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 transition-all",
                      fieldStateClass(validation.getState("lastName")),
                      validation.getState("lastName") === "invalid" && "animate-shake"
                    )}
                    placeholder="Ex: Kamga"
                  />
                  <FieldError message={validation.getError("lastName")} />
                </div>
                {!editingStudent && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Sexe</label>
                    <Select
                      value={formData.gender}
                      onChange={(val) => setFormData({ ...formData, gender: val as Gender })}
                      options={[
                        { label: 'Masculin', value: 'Male' },
                        { label: 'Féminin', value: 'Female' },
                      ]}
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Téléphone</label>
                  <input
                    type="tel"
                    value={formData.contact}
                    onChange={(e) => {
                      setFormData({ ...formData, contact: e.target.value });
                      validation.markDirty("contact");
                    }}
                    {...validation.inputProps("contact")}
                    className={cn(
                      "w-full bg-background border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 transition-all",
                      fieldStateClass(validation.getState("contact")),
                      validation.getState("contact") === "invalid" && "animate-shake"
                    )}
                    placeholder="Ex: +237..."
                  />
                  <FieldError message={validation.getError("contact")} />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2 text-primary font-medium text-sm pb-2 border-b border-border">
                <CheckCircle2 className="w-4 h-4" />
                Détails de l’inscription
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Formation</label>
                  <Select
                    value={formData.formationId}
                    onChange={(val) => {
                      setFormData({ ...formData, formationId: val, classId: '' });
                      validation.markChanged("formationId");
                    }}
                    onBlur={() => validation.markTouched("formationId")}
                    validationState={editingStudent ? "idle" : validation.getState("formationId")}
                    placeholder="Sélectionner une formation"
                    disabled={!!editingStudent}
                    options={formations.map(f => ({ label: f.name, value: f.id }))}
                  />
                  <FieldError message={validation.getError("formationId")} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Classe</label>
                  <Select
                    value={formData.classId}
                    onChange={(val) => {
                      setFormData({ ...formData, classId: val });
                      validation.markChanged("classId");
                    }}
                    onBlur={() => validation.markTouched("classId")}
                    validationState={validation.getState("classId")}
                    placeholder="Sélectionner une classe"
                    disabled={!formData.formationId}
                    options={classes
                      .filter(c => {
                        if (c.formationId !== formData.formationId) return false;
                        if (editingStudent && c.id === editingStudent.classId) return true;
                        return c.status === 'ouverte';
                      })
                      .map(c => ({ label: c.name, value: c.id }))
                    }
                  />
                  <FieldError message={validation.getError("classId")} />
                </div>
                {!editingStudent && selectedFormationForForm?.hasLevels && selectedFormationForForm.levels && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Niveau initial</label>
                    <Select
                      value={formData.currentLevel}
                      onChange={(val) => setFormData({ ...formData, currentLevel: val })}
                      placeholder="Sélectionner un niveau"
                      options={selectedFormationForForm.levels.map((lvl) => ({ label: lvl.name, value: lvl.id }))}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Date d’inscription</label>
                  <DatePicker
                    disablePastDates={!editingStudent}
                    value={formData.enrollmentDate ? new Date(formData.enrollmentDate) : undefined}
                    validationState={validation.getState("enrollmentDate")}
                    onBlur={() => validation.markTouched("enrollmentDate")}
                    onChange={(d) => {
                      if (d) {
                        const localDate = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                        setFormData({ ...formData, enrollmentDate: localDate });
                      } else {
                        setFormData({ ...formData, enrollmentDate: '' });
                      }
                      validation.markChanged("enrollmentDate");
                    }}
                  />
                  <FieldError message={validation.getError("enrollmentDate")} />
                </div>

                {!editingStudent && formData.classId && (
                  <div className="sm:col-span-2 pt-4 border-t border-border mt-2 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">Configuration du paiement</span>
                      <span className="text-sm font-semibold text-primary bg-primary-soft px-3 py-1 rounded-full">Coût total : {formatCurrency(totalCost)}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Frais d’inscription (1er paiement)</label>
                        <div className="relative">
                          <input
                            type="number"
                            value={formData.registrationFee}
                            onChange={(e) => {
                              setFormData({ ...formData, registrationFee: e.target.value });
                              validation.markDirty("registrationFee");
                            }}
                            {...validation.inputProps("registrationFee")}
                            className={cn(
                              "w-full bg-background border rounded-md pl-3 pr-16 py-2 text-sm focus:outline-none focus:ring-1 transition-all",
                              fieldStateClass(validation.getState("registrationFee")),
                              validation.getState("registrationFee") === "invalid" && "animate-shake"
                            )}
                            placeholder="Montant payé aujourd'hui"
                            min="0"
                            max={totalCost}
                          />
                          <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                            <span className="text-xs text-muted-foreground font-medium">FCFA</span>
                          </div>
                        </div>
                        <FieldError message={validation.getError("registrationFee")} />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Mode de paiement</label>
                        <Select
                          value={formData.paymentMethod}
                          onChange={(val) => setFormData({ ...formData, paymentMethod: val as PaymentMethod })}
                          options={[
                            { label: 'Espèces', value: 'Espèces' },
                            { label: 'Mobile Money', value: 'Mobile Money' },
                            { label: 'Virement bancaire', value: 'Virement' },
                            { label: 'Chèque', value: 'Chèque' }
                          ]}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Nombre d’échéances</label>
                        <input
                          type="number"
                          value={formData.installmentsCount}
                          onChange={(e) => {
                            setFormData({ ...formData, installmentsCount: e.target.value });
                            validation.markDirty("installmentsCount");
                          }}
                          {...validation.inputProps("installmentsCount")}
                          className={cn(
                            "w-full bg-background border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 transition-all",
                            fieldStateClass(validation.getState("installmentsCount"))
                          )}
                          min="1"
                          max="12"
                        />
                        <FieldError message={validation.getError("installmentsCount")} />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Intervalle</label>
                        <Select
                          value={formData.installmentInterval}
                          onChange={(val) => setFormData({ ...formData, installmentInterval: val as IntervalType })}
                          options={[
                            { label: '1 semaine', value: '1_semaine' },
                            { label: '2 semaines', value: '2_semaines' },
                            { label: '3 semaines', value: '3_semaines' },
                            { label: '1 mois', value: '1_mois' },
                            { label: '2 mois', value: '2_mois' },
                            { label: '3 mois', value: '3_mois' },
                          ]}
                        />
                      </div>
                    </div>

                    <div className="bg-secondary/50 rounded-lg p-3 border border-border flex items-center justify-between mt-2">
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground font-medium">Reste à payer</span>
                        <span className="text-sm font-bold text-foreground">{formatCurrency(remainingAmount)}</span>
                      </div>
                      {remainingAmount > 0 && parseInt(formData.installmentsCount) > 0 && (
                        <div className="text-right flex flex-col">
                          <span className="text-xs text-muted-foreground font-medium">Soit par échéance</span>
                          <span className="text-sm font-bold text-primary">
                            {formatCurrency(Math.round(remainingAmount / (parseInt(formData.installmentsCount) || 1)))}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-md text-sm font-medium border border-border hover:bg-secondary transition-colors"
              >
                Annuler
              </button>
              <LoadingButton
                type="submit"
                loading={isSubmitting}
                loadingText="Enregistrement..."
                className="px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:opacity-90"
              >
                {editingStudent ? "Enregistrer" : "Ajouter l'étudiant"}
              </LoadingButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Archive Confirmation Modal */}
      <ArchiveConfirmModal
        isOpen={!!studentToDelete}
        onClose={() => !isDeleting && setStudentToDelete(null)}
        onConfirm={handleDelete}
        title={isAdmin ? "Archiver cet étudiant ?" : "Demander l'archivage"}
        itemName={studentToDelete ? `${studentToDelete.firstName} ${studentToDelete.lastName}` : ""}
        isAdmin={isAdmin}
        isLoading={isDeleting}
      />

      {receiptTarget && (
        <ReceiptModal
          isOpen={!!receiptTarget}
          onClose={() => setReceiptTarget(null)}
          student={receiptTarget.student}
          payment={receiptTarget.payment}
          organization={organization ?? undefined}
          center={receiptTarget.center}
        />
      )}
    </div>
  );
}

export default function StudentsPage() {
  return (
    <Suspense fallback={null}>
      <StudentsPageContent />
    </Suspense>
  );
}

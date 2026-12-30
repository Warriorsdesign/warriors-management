"use client";

import React, { useMemo, useState } from "react";
import { Plus, MoreHorizontal, Edit, Archive, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { ArchiveConfirmModal } from "@/components/ui/archive-confirm-modal";
import { LoadingButton } from "@/components/ui/loading-button";
import { PrerequisiteNotice } from "@/components/ui/prerequisite-notice";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { FieldError } from "@/components/ui/field-feedback";
import { TableSkeleton } from "@/components/ui/skeleton";
import { usePayments, createPayment, updatePayment, deletePayment } from "@/lib/hooks/usePayments";
import { useCenters } from "@/lib/hooks/useCenters";
import { useFormations } from "@/lib/hooks/useFormations";
import { useClasses } from "@/lib/hooks/useClasses";
import { useStudents } from "@/lib/hooks/useStudents";
import { resolvePrerequisite } from "@/lib/business/prerequisites";
import { useCan, useSession } from "@/lib/hooks/useSession";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { ApiClientError } from "@/lib/api/client";
import { useUIStore } from "@/lib/store/useUIStore";
import {
  fieldStateClass,
  useLiveValidation,
  validatePositiveNumber,
  validateRequired,
} from "@/lib/validation/liveField";
import type { PaymentDTO } from "@/lib/api/types";
import type { PaymentMethod } from "@/lib/types/enums";

const OPTIONAL_FIELDS = ["reference"] as const;

export default function PaymentsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<PaymentDTO | null>(null);
  const [paymentToDelete, setPaymentToDelete] = useState<PaymentDTO | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const canWrite = useCan("payments", "write");
  const { roles } = useSession();
  const isAdmin = roles.includes("ADMIN");
  const [editReason, setEditReason] = useState("");
  const [editReasonError, setEditReasonError] = useState("");

  const debouncedSearch = useDebouncedValue(searchQuery);
  const selectedCenterIds = useUIStore((state) => state.selectedCenterIds);
  const { data: payments, meta, isLoading } = usePayments({ search: debouncedSearch, centerId: selectedCenterIds, page, pageSize: 10 });
  const { centers, isLoading: isCentersLoading } = useCenters();
  const { formations, isLoading: isFormationsLoading } = useFormations();
  const { classes, isLoading: isClassesLoading } = useClasses();
  const { data: students, isLoading: isStudentsLoading } = useStudents({ pageSize: 100 });
  const missingPrereq = resolvePrerequisite("payment", {
    isLoading: isCentersLoading || isFormationsLoading || isClassesLoading || isStudentsLoading,
    centers: centers.length,
    formations: formations.length,
    classes: classes.length,
    students: students.length,
  });

  React.useEffect(() => {
    setPage(1);
  }, [selectedCenterIds]);

  const [formData, setFormData] = useState({
    studentId: "",
    amount: "",
    method: "Espèces" as PaymentMethod,
    date: new Date().toISOString().split('T')[0],
    reference: "",
  });

  const formRules = useMemo(
    () => ({
      studentId: (v: string) => (editingPayment ? "" : validateRequired(v, "Veuillez sélectionner un étudiant.")),
      amount: (v: string) =>
        validatePositiveNumber(v, {
          requiredMessage: "Veuillez saisir le montant.",
          invalidMessage: "Montant invalide (doit être > 0).",
        }),
      date: (v: string) => validateRequired(v, "La date est requise."),
      reference: () => "",
    }),
    [editingPayment]
  );
  const validation = useLiveValidation(formData, formRules, { optionalFields: OPTIONAL_FIELDS });

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as Element).closest('.action-dropdown-container')) return;
      setOpenDropdownId(null);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const openAddModal = () => {
    setEditingPayment(null);
    setFormData({
      studentId: students.length > 0 ? students[0].id : "",
      amount: "",
      method: "Espèces",
      date: new Date().toISOString().split('T')[0],
      reference: "",
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const openEditModal = (p: PaymentDTO) => {
    setEditingPayment(p);
    setEditReason("");
    setEditReasonError("");
    setFormData({
      studentId: p.studentId,
      amount: p.amount.toString(),
      method: p.method,
      date: p.date.split('T')[0],
      reference: p.reference || "",
    });
    validation.reset();
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validateAll()) return;
    if (editingPayment && !isAdmin && editReason.trim().length < 3) {
      setEditReasonError("Veuillez indiquer un motif (au moins 3 caractères).");
      return;
    }
    setIsSubmitting(true);
    try {
      if (editingPayment) {
        const res = await updatePayment(editingPayment.id, {
          amount: parseInt(formData.amount, 10),
          method: formData.method,
          date: formData.date,
          reference: formData.reference || undefined,
          ...(editReason.trim() ? { reason: editReason.trim() } : {}),
        });
        if (res?.pendingApproval) {
          useUIStore.getState().showToast(res.message ?? "Demande envoyée à l'administrateur.", "success");
        } else {
          useUIStore.getState().showToast("Paiement modifié avec succès.", "success");
        }
      } else {
        await createPayment({
          studentId: formData.studentId,
          amount: parseInt(formData.amount, 10),
          method: formData.method,
          date: formData.date,
          reference: formData.reference || undefined,
        });
        useUIStore.getState().showToast("Paiement enregistré avec succès.", "success");
      }
      setIsModalOpen(false);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (reason: string) => {
    if (!paymentToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await deletePayment(paymentToDelete.id, reason);
      if (res?.pendingApproval) {
        useUIStore.getState().showToast(res.message ?? "Demande d'archivage envoyée à l'administrateur.", "success");
      } else {
        useUIStore.getState().showToast("Paiement archivé avec succès.", "success");
      }
      setPaymentToDelete(null);
    } catch (err) {
      useUIStore.getState().showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const studentOptions = students.map(s => ({
    label: `${s.firstName} ${s.lastName} (${s.matricule})`,
    value: s.id
  }));
  if (editingPayment?.student && !studentOptions.some(o => o.value === editingPayment.studentId)) {
    studentOptions.unshift({
      label: `${editingPayment.student.firstName} ${editingPayment.student.lastName} (${editingPayment.student.matricule}) — Archivé`,
      value: editingPayment.studentId,
    });
  }

  const methodOptions = [
    { label: "Espèces", value: "Espèces" },
    { label: "Virement", value: "Virement" },
    { label: "Chèque", value: "Chèque" },
    { label: "Mobile Money", value: "Mobile Money" },
    { label: "Virement Bancaire", value: "Bank Transfer" },
  ];

  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.pageSize)) : 1;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Paiements</h1>
          <p className="text-sm text-muted-foreground mt-1">Gérez les encaissements et reçus.</p>
        </div>
        {canWrite && (
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Enregistrer un paiement
          </button>
        )}
      </div>

      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
        <div className="relative w-full md:w-1/2">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Rechercher un paiement (étudiant, N° reçu)..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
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
        {!isLoading && payments.length === 0 ? (
          <div className="p-8 text-center">
            <h3 className="text-lg font-medium text-foreground mb-2">Aucun paiement</h3>
            <p className="text-sm text-muted-foreground">Il n’y a actuellement aucun paiement enregistré.</p>
          </div>
        ) : (
          <div className="overflow-x-auto pb-4 min-h-[250px]">
            <table className="w-full text-sm text-left">
              <thead className="bg-secondary/50 text-muted-foreground">
                <tr>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Étudiant</th>
                  <th className="px-6 py-3 font-medium">Méthode</th>
                  <th className="px-6 py-3 font-medium">N° Reçu</th>
                  <th className="px-6 py-3 font-medium">Enregistré par</th>
                  <th className="px-6 py-3 font-medium text-right">Montant</th>
                  {canWrite && <th className="px-6 py-3 font-medium w-16"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? <TableSkeleton rows={6} columns={canWrite ? 7 : 6} /> : payments.map((p) => (
                  <tr key={p.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="px-6 py-4 text-muted-foreground">{new Date(p.date).toLocaleDateString('fr-FR')}</td>
                    <td className="px-6 py-4 font-medium text-foreground">
                      <span>{p.student ? `${p.student.firstName} ${p.student.lastName}` : 'Inconnu'}</span>
                      {p.student?.archivedAt && (
                        <span className="ml-2 inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium bg-secondary text-muted-foreground">
                          Étudiant archivé
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 capitalize text-muted-foreground">{p.method?.replace('_', ' ')}</td>
                    <td className="px-6 py-4 font-medium text-foreground whitespace-nowrap tabular-nums">
                      {p.receiptNumber || `RC-${String(new Date(p.date).getFullYear()).slice(-2)}-${p.id.slice(-4).toUpperCase()}`}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {p.recordedBy ? `${p.recordedBy.firstName} ${p.recordedBy.lastName}` : '-'}
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-emerald-600">+{formatCurrency(p.amount)}</td>
                    {canWrite && (
                      <td className="px-6 py-4 text-right relative action-dropdown-container">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenDropdownId(openDropdownId === p.id ? null : p.id);
                          }}
                          className="p-2 hover:bg-secondary rounded-md text-muted-foreground transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {openDropdownId === p.id && (
                          <div className="absolute right-6 top-10 mt-1 w-48 bg-card border border-border rounded-lg shadow-lg py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                            <button
                              onClick={() => {
                                openEditModal(p);
                                setOpenDropdownId(null);
                              }}
                              className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-secondary w-full text-left"
                            >
                              <Edit className="w-4 h-4" /> Modifier
                            </button>
                            <button
                              onClick={() => {
                                setPaymentToDelete(p);
                                setOpenDropdownId(null);
                              }}
                              className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 w-full text-left"
                            >
                              <Archive className="w-4 h-4" /> Archiver
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.total > 0 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">
              {meta.total} paiement{meta.total > 1 ? 's' : ''}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="p-1.5 rounded-md border border-border text-muted-foreground hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-muted-foreground">Page {page} / {totalPages}</span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="p-1.5 rounded-md border border-border text-muted-foreground hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSubmitting && setIsModalOpen(false)}
        title={editingPayment ? "Modifier le paiement" : "Enregistrer un paiement"}
        contentClassName="overflow-visible"
      >
        {!editingPayment && missingPrereq ? (
          <PrerequisiteNotice
            issue={missingPrereq}
            onClose={() => setIsModalOpen(false)}
            className="border-0 p-2 bg-transparent"
          />
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2" noValidate data-live-form="true">

            <div className="space-y-2 relative z-50">
              <label className="text-sm font-medium">Étudiant</label>
              <Select
                options={studentOptions}
                value={formData.studentId}
                onChange={(val) => {
                  setFormData({ ...formData, studentId: val });
                  validation.markChanged("studentId");
                }}
                onBlur={() => validation.markTouched("studentId")}
                validationState={editingPayment ? "idle" : validation.getState("studentId")}
                placeholder="Sélectionner un étudiant"
                isSearchable={true}
                disabled={!!editingPayment}
              />
              <FieldError message={validation.getError("studentId")} />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Montant (FCFA)</label>
              <input
                type="number"
                value={formData.amount}
                onChange={e => {
                  setFormData({ ...formData, amount: e.target.value });
                  validation.markDirty("amount");
                }}
                {...validation.inputProps("amount")}
                required
                min="1"
                className={cn(
                  "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                  fieldStateClass(validation.getState("amount")),
                  validation.getState("amount") === "invalid" && "animate-shake"
                )}
              />
              <FieldError message={validation.getError("amount")} />
            </div>

            <div className="grid grid-cols-2 gap-4 relative z-40">
              <div className="space-y-2">
                <label className="text-sm font-medium">Méthode</label>
                <Select
                  options={methodOptions}
                  value={formData.method}
                  onChange={(val) => setFormData({ ...formData, method: val as PaymentMethod })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Date</label>
                <DatePicker
                  value={formData.date ? new Date(formData.date) : undefined}
                  onChange={(d) => {
                    setFormData({ ...formData, date: d ? d.toISOString().split('T')[0] : "" });
                    validation.markChanged("date");
                  }}
                  onBlur={() => validation.markTouched("date")}
                  validationState={validation.getState("date")}
                />
                <FieldError message={validation.getError("date")} />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Référence (optionnel)</label>
              <input
                type="text"
                value={formData.reference}
                onChange={e => {
                  setFormData({ ...formData, reference: e.target.value });
                  validation.markDirty("reference");
                }}
                {...validation.inputProps("reference")}
                className={cn(
                  "w-full p-2 border rounded-md bg-background focus:outline-none focus:ring-1 transition-all text-sm",
                  fieldStateClass(validation.getState("reference"))
                )}
                placeholder="Ex: Ref chèque ou transaction mobile"
              />
            </div>

            {editingPayment && !isAdmin && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">
                  Motif de la modification <span className="text-rose-600">*</span>
                </label>
                <textarea
                  value={editReason}
                  onChange={(e) => {
                    setEditReason(e.target.value);
                    if (editReasonError) setEditReasonError("");
                  }}
                  rows={2}
                  placeholder="Expliquez la raison de cette modification..."
                  className="w-full p-2 border border-border rounded-md bg-background text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                {editReasonError && <p className="text-xs text-rose-600 dark:text-rose-400">{editReasonError}</p>}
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
                {editingPayment ? "Enregistrer" : "Valider le paiement"}
              </LoadingButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Archive Confirmation Modal */}
      <ArchiveConfirmModal
        isOpen={!!paymentToDelete}
        onClose={() => !isDeleting && setPaymentToDelete(null)}
        onConfirm={handleDelete}
        title={isAdmin ? "Archiver ce paiement ?" : "Demander l'archivage"}
        itemName={paymentToDelete ? `${paymentToDelete.receiptNumber ?? "Paiement"} (${formatCurrency(paymentToDelete.amount)})` : ""}
        isAdmin={isAdmin}
        isLoading={isDeleting}
      />
    </div>
  );
}

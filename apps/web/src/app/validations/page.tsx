"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Bell,
  CheckCheck,
  Info,
  ShieldAlert,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { LoadingButton } from "@/components/ui/loading-button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useApprovals,
  useNotifications,
  approveRequest,
  rejectRequest,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/hooks/useApprovals";
import { useSession } from "@/lib/hooks/useSession";
import { useUIStore } from "@/lib/store/useUIStore";
import { ApiClientError } from "@/lib/api/client";
import type { ApprovalRequestDTO } from "@/lib/api/types";
import { cn, formatCurrency } from "@/lib/utils";

const ACTION_LABELS: Record<string, string> = {
  ARCHIVE_STUDENT: "Archivage d'étudiant",
  ARCHIVE_PAYMENT: "Archivage de paiement",
  ARCHIVE_EXPENSE: "Archivage de dépense",
  ARCHIVE_CLASS: "Archivage de classe",
  ARCHIVE_FORMATION: "Archivage de formation",
  ARCHIVE_USER: "Archivage d'utilisateur",
  UPDATE_PAYMENT: "Modification de paiement",
  UPDATE_EXPENSE: "Modification de dépense",
  CHANGE_STUDENT_STATUS: "Changement de statut étudiant",
  UPDATE_FORMATION_COST: "Modification coût de formation",
};

const FIELD_LABELS: Record<string, string> = {
  amount: "Montant",
  totalCost: "Coût total",
  method: "Mode",
  date: "Date",
  motif: "Motif interne",
  reference: "Référence",
  title: "Titre",
  category: "Catégorie",
  status: "Statut",
  currentStatus: "Statut",
  className: "Classe",
  matricule: "Matricule",
  duration: "Durée (mois)",
  capacity: "Capacité",
  email: "Email",
};

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if ((key === "amount" || key === "totalCost") && typeof value === "number") {
    return formatCurrency(value);
  }
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

type TabKey = "pending" | "approved" | "rejected" | "notifications";

export default function ValidationsPage() {
  const { roles } = useSession();
  const isAdmin = roles.includes("ADMIN");

  const [activeTab, setActiveTab] = useState<TabKey>("pending");
  const { requests, counts, isLoading } = useApprovals(
    activeTab === "notifications" ? undefined : activeTab
  );
  const { notifications, unreadCount } = useNotifications(true);

  const [actionTarget, setActionTarget] = useState<{
    request: ApprovalRequestDTO;
    mode: "approve" | "reject";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const handleConfirmDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget || isProcessing) return;
    setIsProcessing(true);
    try {
      if (actionTarget.mode === "approve") {
        await approveRequest(actionTarget.request.id, reviewNote || undefined);
        useUIStore.getState().showToast("Demande approuvée et appliquée.", "success");
      } else {
        await rejectRequest(actionTarget.request.id, reviewNote || undefined);
        useUIStore.getState().showToast("Demande refusée.", "success");
      }
      setActionTarget(null);
      setReviewNote("");
    } catch (err) {
      useUIStore
        .getState()
        .showToast(err instanceof ApiClientError ? err.message : "Une erreur est survenue.", "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "pending", label: "En attente", count: counts.pending },
    { key: "approved", label: "Approuvées", count: counts.approved },
    { key: "rejected", label: "Refusées", count: counts.rejected },
    { key: "notifications", label: "Notifications", count: unreadCount },
  ];

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isAdmin ? "Validations & Notifications" : "Mes demandes & Notifications"}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {isAdmin
              ? "Approuvez ou refusez les demandes d'archivage et modifications sensibles de votre équipe."
              : "Suivez l'avancement de vos demandes soumises à l'administrateur."}
          </p>
        </div>

        {activeTab === "notifications" && unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-secondary transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <CheckCheck className="w-4 h-4 text-primary" />
            Tout marquer comme lu
          </button>
        )}
      </div>

      {/* Onglets segmentés */}
      <div className="overflow-x-auto">
        <div
          role="tablist"
          aria-label="Filtrer les validations"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-card border border-border"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap",
                  active
                    ? "bg-primary-soft text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary font-medium"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded text-[11px] font-semibold tabular-nums leading-none",
                    active ? "bg-background text-primary" : "bg-secondary text-muted-foreground"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "notifications" ? (
        <Card className="shadow-none rounded-xl border-border bg-card divide-y divide-border overflow-hidden">
          {notifications.length === 0 ? (
            <div className="p-12 text-center">
              <Bell className="w-8 h-8 text-muted-foreground mx-auto mb-3 opacity-60" />
              <p className="text-sm font-medium text-foreground">Aucune notification</p>
              <p className="text-xs text-muted-foreground mt-1">
                Les alertes et validations apparaîtront ici.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <Link
                key={n.id}
                href={n.href || "/validations"}
                onClick={() => {
                  if (!n.readAt) void markNotificationRead(n.id);
                }}
                className={cn(
                  "flex items-start gap-3 px-5 py-4 hover:bg-secondary/40 transition-colors",
                  !n.readAt && "bg-primary-soft"
                )}
              >
                {n.kind === "approval_needed" ? (
                  <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                ) : n.kind === "approval_approved" ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : n.kind === "approval_rejected" ? (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">{n.title}</p>
                    <span className="text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                      {new Date(n.createdAt).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{n.message}</p>
                </div>
              </Link>
            ))
          )}
        </Card>
      ) : isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="p-5 space-y-3">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </Card>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <Card className="shadow-none rounded-xl border-border bg-card p-12 text-center">
          <ShieldCheck className="w-9 h-9 text-muted-foreground mx-auto mb-3 opacity-60" />
          <p className="text-sm font-medium text-foreground">
            {activeTab === "pending"
              ? "Aucune demande en attente"
              : activeTab === "approved"
                ? "Aucune demande approuvée"
                : "Aucune demande refusée"}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const payloadKeys = req.payload ? Object.keys(req.payload) : [];
            const snapshotKeys = req.snapshot ? Object.keys(req.snapshot) : [];
            const diffKeys = Array.from(new Set([...payloadKeys]));

            return (
              <Card key={req.id} className="shadow-sm rounded-xl border-border bg-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {ACTION_LABELS[req.actionType] ?? req.actionType}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          req.status === "pending"
                            ? "text-amber-600 dark:text-amber-400"
                            : req.status === "approved"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {req.status === "pending"
                          ? "En attente"
                          : req.status === "approved"
                            ? "Approuvée"
                            : "Refusée"}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground">{req.resourceLabel}</p>
                    <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Demandé par <span className="font-medium text-foreground">{req.requestedByName}</span> le{" "}
                      {new Date(req.createdAt).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  {isAdmin && req.status === "pending" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewNote("");
                          setActionTarget({ request: req, mode: "reject" });
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-background text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        Refuser
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewNote("");
                          setActionTarget({ request: req, mode: "approve" });
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approuver
                      </button>
                    </div>
                  )}
                </div>

                {/* Motif obligatoire */}
                <div className="rounded-lg bg-muted/40 border border-border/70 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-foreground">Motif : </span>
                  <span className="text-muted-foreground">{req.reason}</span>
                </div>

                {/* Détails avant / après */}
                {diffKeys.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border border-border rounded-lg overflow-hidden">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 font-medium">Champ</th>
                          <th className="px-3 py-2 font-medium">Avant</th>
                          <th className="px-3 py-2 font-medium">Après</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {diffKeys.map((key) => (
                          <tr key={key}>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {FIELD_LABELS[key] ?? key}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {formatValue(key, req.snapshot?.[key])}
                            </td>
                            <td className="px-3 py-2 font-semibold text-foreground">
                              {formatValue(key, req.payload?.[key])}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  snapshotKeys.length > 0 && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {snapshotKeys.map((key) => (
                        <span key={key}>
                          <span className="font-medium text-foreground">{FIELD_LABELS[key] ?? key} :</span>{" "}
                          {formatValue(key, req.snapshot?.[key])}
                        </span>
                      ))}
                    </div>
                  )
                )}

                {req.reviewedAt && (
                  <p className="text-[11px] text-muted-foreground border-t border-border pt-2.5">
                    Traitée par <span className="font-medium text-foreground">{req.reviewedByName ?? "Administrateur"}</span>{" "}
                    le{" "}
                    {new Date(req.reviewedAt).toLocaleString("fr-FR", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {req.reviewNote ? ` · Note : ${req.reviewNote}` : ""}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Modale de confirmation Approuver / Refuser */}
      <Modal
        isOpen={!!actionTarget}
        onClose={() => !isProcessing && setActionTarget(null)}
        title={actionTarget?.mode === "approve" ? "Approuver cette demande" : "Refuser cette demande"}
      >
        <form onSubmit={handleConfirmDecision} className="space-y-4 pt-2">
          <p className="text-sm text-muted-foreground">
            {actionTarget?.mode === "approve" ? (
              <>
                Confirmez-vous l&apos;exécution de{" "}
                <span className="font-semibold text-foreground">
                  {actionTarget ? ACTION_LABELS[actionTarget.request.actionType] ?? actionTarget.request.actionType : ""}
                </span>{" "}
                sur <span className="font-semibold text-foreground">{actionTarget?.request.resourceLabel}</span> ?
              </>
            ) : (
              <>
                La demande de{" "}
                <span className="font-semibold text-foreground">{actionTarget?.request.requestedByName}</span>{" "}
                ne sera pas appliquée.
              </>
            )}
          </p>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Note / commentaire (optionnel)
            </label>
            <textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={3}
              placeholder="Ajouter une précision pour le demandeur..."
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => setActionTarget(null)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-border hover:bg-secondary transition-colors"
            >
              Annuler
            </button>
            <LoadingButton
              type="submit"
              loading={isProcessing}
              loadingText="Traitement..."
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium text-white",
                actionTarget?.mode === "approve"
                  ? "bg-primary text-primary-foreground hover:opacity-90"
                  : "bg-rose-600 hover:bg-rose-700"
              )}
            >
              {actionTarget?.mode === "approve" ? "Confirmer l'approbation" : "Confirmer le refus"}
            </LoadingButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

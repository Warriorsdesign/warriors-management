"use client";

import React, { useState } from "react";
import { Archive, RotateCcw, Search, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { LoadingButton } from "@/components/ui/loading-button";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useArchives, restoreArchived } from "@/lib/hooks/useApprovals";
import { useUIStore } from "@/lib/store/useUIStore";
import { ApiClientError } from "@/lib/api/client";
import type { ArchivedItemDTO } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type ArchiveFilter = "" | ArchivedItemDTO["resourceType"];

const TYPE_LABELS: Record<ArchivedItemDTO["resourceType"], string> = {
  student: "Étudiant",
  payment: "Paiement",
  expense: "Dépense",
  class: "Classe",
  formation: "Formation",
  user: "Utilisateur",
};

export default function ArchivesPage() {
  const [selectedType, setSelectedType] = useState<ArchiveFilter>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const { items, counts, isLoading } = useArchives({
    type: selectedType,
    search: searchQuery.trim() || undefined,
  });

  const totalCount =
    counts.student + counts.payment + counts.expense + counts.class + counts.formation + counts.user;

  const tabs: { key: ArchiveFilter; label: string; count: number }[] = [
    { key: "", label: "Tous", count: totalCount },
    { key: "student", label: "Étudiants", count: counts.student },
    { key: "payment", label: "Paiements", count: counts.payment },
    { key: "expense", label: "Dépenses", count: counts.expense },
    { key: "class", label: "Classes", count: counts.class },
    { key: "formation", label: "Formations", count: counts.formation },
    { key: "user", label: "Utilisateurs", count: counts.user },
  ];

  const handleRestore = async (item: ArchivedItemDTO) => {
    if (restoringId) return;
    setRestoringId(item.id);
    try {
      await restoreArchived(item.resourceType, item.id);
      useUIStore.getState().showToast(`« ${item.title} » restauré avec succès.`, "success");
    } catch (err) {
      useUIStore
        .getState()
        .showToast(err instanceof ApiClientError ? err.message : "Impossible de restaurer cet élément.", "error");
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Archives</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Consultez et restaurez les éléments archivés. Aucune donnée n&apos;est supprimée définitivement.
        </p>
      </div>

      <Card className="shadow-none rounded-xl border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border overflow-x-auto">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-secondary/70 dark:bg-secondary/40 border border-border/70">
            {tabs.map((tab) => {
              const active = selectedType === tab.key;
              return (
                <button
                  key={tab.key || "all"}
                  type="button"
                  onClick={() => setSelectedType(tab.key)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border whitespace-nowrap transition-all",
                    active
                      ? "bg-card text-foreground shadow-sm border-border/80 font-semibold"
                      : "text-muted-foreground border-transparent hover:text-foreground hover:bg-card/50 font-medium"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[11px] font-semibold tabular-nums leading-none",
                      active ? "bg-primary-soft text-primary" : "bg-background/70 text-muted-foreground"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-3 border-b border-border">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Rechercher dans les archives..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-9 text-sm bg-background border border-border rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Effacer"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto min-h-[240px]">
          <table className="w-full min-w-[680px] text-sm text-left border-collapse">
            <thead className="bg-muted/40 border-b border-border text-muted-foreground text-xs font-medium">
              <tr>
                <th className="px-4 py-3">Élément</th>
                <th className="px-3 py-3">Type</th>
                <th className="px-3 py-3">Archivé par</th>
                <th className="px-3 py-3">Date d&apos;archivage</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <TableSkeleton rows={5} columns={5} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center">
                    <Archive className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-60" />
                    <p className="text-sm font-medium text-foreground">Aucun élément archivé.</p>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={`${item.resourceType}-${item.id}`} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold text-muted-foreground whitespace-nowrap">
                      {TYPE_LABELS[item.resourceType]}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {item.archivedByName ?? "—"}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {new Date(item.archivedAt).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <LoadingButton
                        type="button"
                        loading={restoringId === item.id}
                        loadingText="Restauration..."
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() => void handleRestore(item)}
                        className="h-8 px-3 rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:border-primary hover:text-primary hover:bg-primary-soft transition-colors"
                      >
                        Restaurer
                      </LoadingButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

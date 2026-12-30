"use client";

import React, { useEffect, useState } from "react";
import { Archive } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { LoadingButton } from "@/components/ui/loading-button";

interface ArchiveConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  title: string;
  itemName: string;
  description?: string;
  isAdmin: boolean;
  isLoading: boolean;
}

/**
 * Modale standard d'archivage réversible.
 * - Pour un ADMIN : archive immédiatement avec confirmation.
 * - Pour un non-ADMIN : exige un motif obligatoire et envoie la demande en validation.
 */
export function ArchiveConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  itemName,
  description,
  isAdmin,
  isLoading,
}: ArchiveConfirmModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReason("");
      setError("");
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim();
    if (!isAdmin && clean.length < 3) {
      setError("Veuillez indiquer un motif (au moins 3 caractères).");
      return;
    }
    setError("");
    await onConfirm(clean);
  };

  return (
    <Modal isOpen={isOpen} onClose={() => !isLoading && onClose()} title={title}>
      <form onSubmit={handleSubmit} className="space-y-5 py-2">
        <div className="flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-14 h-14 bg-amber-50 dark:bg-amber-950/40 rounded-full flex items-center justify-center">
            <Archive className="w-7 h-7 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-sm text-muted-foreground max-w-sm">
            {isAdmin ? (
              <>
                Vous êtes sur le point d&apos;archiver{" "}
                <span className="font-semibold text-foreground">{itemName}</span>.
                <br />
                {description ?? "L'élément sera masqué des vues actives mais restera restaurable dans les Archives."}
              </>
            ) : (
              <>
                L&apos;archivage de{" "}
                <span className="font-semibold text-foreground">{itemName}</span>{" "}
                nécessite la validation d&apos;un administrateur.
              </>
            )}
          </p>
        </div>

        {!isAdmin && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Motif de la demande <span className="text-rose-600">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError("");
              }}
              rows={3}
              required
              placeholder="Expliquez pourquoi cet élément doit être archivé..."
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          </div>
        )}

        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg text-sm font-medium border border-border hover:bg-secondary transition-colors disabled:opacity-50"
          >
            Annuler
          </button>
          <LoadingButton
            type="submit"
            loading={isLoading}
            loadingText={isAdmin ? "Archivage..." : "Envoi..."}
            className="px-5 py-2.5 rounded-lg text-sm font-medium bg-amber-600 text-white hover:bg-amber-700 shadow-sm"
          >
            {isAdmin ? "Oui, archiver" : "Demander l'archivage"}
          </LoadingButton>
        </div>
      </form>
    </Modal>
  );
}

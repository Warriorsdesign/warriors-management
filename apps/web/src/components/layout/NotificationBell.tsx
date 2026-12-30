"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ShieldAlert, CheckCircle2, XCircle, Info } from "lucide-react";
import { useNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/hooks/useApprovals";
import { cn } from "@/lib/utils";

function kindIcon(kind: string) {
  switch (kind) {
    case "approval_needed":
      return <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />;
    case "approval_approved":
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />;
    case "approval_rejected":
      return <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />;
    default:
      return <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />;
  }
}

export function NotificationBell() {
  const { notifications, unreadCount, pendingApprovalsCount, mutate } = useNotifications(true);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadNotifications = notifications.filter((n) => !n.readAt);
  const badgeCount = Math.max(unreadCount, pendingApprovalsCount);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-label="Notifications et validations"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
      >
        <Bell className="w-4 h-4" />
        {badgeCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-xl border border-border bg-card shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
            <div>
              <p className="text-sm font-semibold text-foreground">Notifications</p>
              {pendingApprovalsCount > 0 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                  {pendingApprovalsCount} validation{pendingApprovalsCount > 1 ? "s" : ""} en attente
                </p>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const now = new Date().toISOString();
                  void mutate(
                    (prev) =>
                      prev
                        ? {
                          ...prev,
                          data: prev.data.map((item) => ({ ...item, readAt: item.readAt ?? now })),
                          unreadCount: 0,
                        }
                        : prev,
                    false
                  );
                  void markAllNotificationsRead();
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tout lire
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {unreadNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                Aucune nouvelle notification.
              </div>
            ) : (
              unreadNotifications.slice(0, 8).map((n) => (
                <Link
                  key={n.id}
                  href={n.href || "/validations"}
                  onClick={() => {
                    const now = new Date().toISOString();
                    void mutate(
                      (prev) =>
                        prev
                          ? {
                            ...prev,
                            data: prev.data.map((item) =>
                              item.id === n.id ? { ...item, readAt: now } : item
                            ),
                            unreadCount: Math.max(0, prev.unreadCount - 1),
                          }
                          : prev,
                      false
                    );
                    void markNotificationRead(n.id);
                    setIsOpen(false);
                  }}
                  className={cn(
                    "flex items-start gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors",
                    !n.readAt && "bg-primary-soft"
                  )}
                >
                  {kindIcon(n.kind)}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground leading-snug">{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                    <p className="text-[10px] text-muted-foreground mt-1 tabular-nums">
                      {new Date(n.createdAt).toLocaleString("fr-FR", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  {!n.readAt && <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-1.5" />}
                </Link>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border bg-muted/20 text-center">
            <Link
              href="/validations"
              onClick={() => setIsOpen(false)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Voir toutes les validations & notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

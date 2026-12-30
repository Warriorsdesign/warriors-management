"use client"
import React, { useEffect } from "react";
import { Download, Menu } from "lucide-react";
import { useCenters } from "@/lib/hooks/useCenters";
import { Badge } from "@/components/ui/badge";
import { useUIStore } from "@/lib/store/useUIStore";
import { useSession } from "@/lib/hooks/useSession";
import { usePathname } from "next/navigation";
import { MultiSelect } from "@/components/ui/multi-select";
import { UserMenu } from "@/components/layout/UserMenu";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { cn } from "@/lib/utils";

export function Topbar() {
  const toggleMobileMenu = useUIStore(state => state.toggleMobileMenu);
  const selectedCenters = useUIStore(state => state.selectedCenterIds);
  const setSelectedCenters = useUIStore(state => state.setSelectedCenterIds);
  const topbarAction = useUIStore(state => state.topbarAction);
  const pathname = usePathname();
  const { user: userProfile, roles } = useSession();
  const { centers, isLoading: isCentersLoading } = useCenters();

  const centerOptions = centers.map(c => ({ label: c.name, value: c.id }));
  // Utilisateur restreint à ses centres (voir lib/auth/centerScope.ts) : "Tous les centres" serait trompeur.
  const isRestricted = !roles.includes('ADMIN') && (userProfile?.centers.length ?? 0) > 0;
  const centerFilterLabel = isRestricted ? (centers.length === 1 ? centers[0].name : 'Mes centres') : 'Tous les centres';

  const isAdminView = pathname.startsWith('/centers') || pathname.startsWith('/users') || pathname.startsWith('/settings');
  const showCenterFilter = !isAdminView && centers.length > 1;

  useEffect(() => {
    if (!isCentersLoading && centers.length <= 1 && selectedCenters.length > 0) {
      setSelectedCenters([]);
    }
  }, [isCentersLoading, centers.length, selectedCenters.length, setSelectedCenters]);

  return (
    <header className="h-16 bg-card border-b border-border flex items-center justify-between px-4 md:px-6 sticky top-0 z-30 w-full">
      <div className="flex items-center gap-4 flex-1">
        <button
          onClick={toggleMobileMenu}
          className="md:hidden text-muted-foreground hover:text-foreground"
        >
          <Menu className="w-6 h-6" />
        </button>
      </div>

      <div data-tour="topbar-controls" className="flex items-center gap-2 md:gap-4 justify-end">
        {/* Center Selector */}
        {showCenterFilter && (
          <MultiSelect
            label={centerFilterLabel}
            options={centerOptions}
            selectedValues={selectedCenters}
            onChange={setSelectedCenters}
            className="w-36 md:w-48 flex-shrink-0"
          />
        )}

        {topbarAction && (
          <button
            type="button"
            onClick={topbarAction.onClick}
            className="flex items-center gap-2 h-8 px-3.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity shadow-sm whitespace-nowrap flex-shrink-0"
          >
            <span className="sm:hidden">Exporter</span>
            <span className="hidden sm:inline">{topbarAction.label}</span>
            <Download className="w-3.5 h-3.5 flex-shrink-0" />
          </button>
        )}

        {/* Search Bar removed to avoid duplication */}

        <div
          className={cn(
            "flex items-center gap-2 md:gap-3",
            (showCenterFilter || Boolean(topbarAction)) && "border-l border-border pl-3 md:pl-4"
          )}
        >
          <Badge variant="outline" className="h-7 px-2 font-medium bg-card text-muted-foreground whitespace-nowrap hidden sm:inline-flex">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-2 flex-shrink-0"></span>
            Système à jour
          </Badge>

          <NotificationBell />

          <UserMenu />
        </div>
      </div>
    </header>
  );
}

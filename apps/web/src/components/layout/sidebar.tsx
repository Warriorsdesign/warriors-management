"use client"
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  CreditCard,
  Receipt,
  Settings,
  ChevronLeft,
  Layers,
  Building,
  Users as UsersIcon,
  BarChart3,
  Briefcase,
  LogOut,
  Loader2,
  ShieldCheck,
  Archive,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/lib/store/useUIStore";
import { useSession } from "@/lib/hooks/useSession";
import { useNotifications } from "@/lib/hooks/useApprovals";
import type { PermissionResource } from "@/lib/auth/permissionCatalog";
import { logout } from "@/lib/auth/logout";

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  resource: PermissionResource | null;
  adminOnly?: boolean;
}

const gestionItems: NavItem[] = [
  { name: "Étudiants", href: "/students", icon: GraduationCap, resource: "students" },
  { name: "Formations", href: "/formations", icon: Layers, resource: "formations" },
  { name: "Classes", href: "/classes", icon: Users, resource: "classes" },
  { name: "Personnel", href: "/staff", icon: Briefcase, resource: null },
];

const financesItems: NavItem[] = [
  { name: "Paiements", href: "/payments", icon: CreditCard, resource: "payments" },
  { name: "Dépenses", href: "/expenses", icon: Receipt, resource: "expenses" },
  { name: "Rapports", href: "/reports", icon: BarChart3, resource: "reports" },
];

const adminItems: NavItem[] = [
  { name: "Validations", href: "/validations", icon: ShieldCheck, resource: null },
  { name: "Archives", href: "/archives", icon: Archive, resource: null, adminOnly: true },
  { name: "Centres", href: "/centers", icon: Building, resource: "centers" },
  { name: "Utilisateurs", href: "/users", icon: UsersIcon, resource: "users" },
  { name: "Paramètres", href: "/settings", icon: Settings, resource: null },
];

/*
 * Repli de la barre latérale : la géométrie ne change pas entre les deux états (mêmes marges,
 * icônes à la même position). Seule la largeur s'anime ; les textes s'estompent. Repliée,
 * la barre fait 76 px : 16 px de marge + 12 px de retrait + icône de 20 px = icône centrée.
 */
const EASE = "ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none";

/** Texte qui s'efface vite au repli et réapparaît après l'ouverture de la barre. */
function fadeText(collapsed: boolean) {
  return cn(
    "transition-opacity",
    EASE,
    collapsed ? "opacity-0 duration-150" : "opacity-100 duration-300 delay-100"
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { isMobileMenuOpen, closeMobileMenu, isSidebarCollapsed: collapsed, toggleSidebar } = useUIStore();
  const { organization, permissions, roles } = useSession();
  const isAdmin = roles.includes("ADMIN");
  const { pendingApprovalsCount } = useNotifications(true);

  // Menu construit à partir des permissions effectives du rôle (voir /api/auth/me).
  const canRead = (resource: PermissionResource | null, adminOnly?: boolean) => {
    if (adminOnly && !isAdmin) return false;
    if (!resource) return true;
    return permissions?.[resource]?.read ?? false;
  };

  const sections = [
    { key: "pilotage", title: "Pilotage", items: [{ name: "Tableau de bord", href: "/", icon: LayoutDashboard, resource: null }] },
    { key: "gestion", title: "Gestion", items: gestionItems.filter((item) => canRead(item.resource, item.adminOnly)) },
    // Finances : section masquée si le rôle n'a accès à aucun de ses modules
    { key: "finances", title: "Finances", items: financesItems.filter((item) => canRead(item.resource, item.adminOnly)) },
    { key: "administration", title: "Administration", items: adminItems.filter((item) => canRead(item.resource, item.adminOnly)) },
  ].filter((section) => section.items.length > 0);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // Compute initials for logo fallback
  const getInitials = (name?: string) => {
    if (!name) return "WM";
    return name
      .split(' ')
      .filter(Boolean)
      .map(word => word[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 md:hidden"
          onClick={closeMobileMenu}
        />
      )}

      <aside className={cn(
        "fixed md:sticky top-0 left-0 z-50 h-screen bg-card border-r border-border flex-shrink-0 whitespace-nowrap",
        "transition-[width,transform] duration-300",
        EASE,
        isMobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        collapsed ? "w-[76px]" : "w-[220px]"
      )}>
        {/* Floating Toggle Button */}
        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? "Déplier le menu" : "Replier le menu"}
          aria-expanded={!collapsed}
          className="hidden md:flex absolute -right-3 top-6 w-6 h-6 bg-card border border-border rounded-full items-center justify-center text-muted-foreground hover:text-foreground z-10 shadow-sm cursor-pointer transition-colors"
        >
          <ChevronLeft className={cn("w-3 h-3 transition-transform duration-300", EASE, collapsed && "rotate-180")} />
        </button>

        <div className="w-full h-full flex flex-col overflow-x-hidden">
          {/* Brand Header */}
          <div className="h-16 flex items-center border-b border-border px-[22px]">
            <div className="flex items-center gap-3 w-full overflow-hidden">
              {organization?.logoUrl ? (
                <div className="relative w-8 h-8 rounded overflow-hidden flex-shrink-0 bg-white">
                  <Image key={organization.logoUrl} src={organization.logoUrl} alt="Logo" fill unoptimized className="object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                </div>
              ) : (
                <div className="w-8 h-8 bg-primary rounded flex items-center justify-center text-primary-foreground font-bold text-xs flex-shrink-0">
                  {getInitials(organization?.name)}
                </div>
              )}
              <div className={cn("flex-1 overflow-hidden", fadeText(collapsed))} aria-hidden={collapsed}>
                <h2 className="font-bold text-sm text-card-foreground truncate">
                  {organization?.name || "Warriors Management"}
                </h2>
                <p className="text-[11px] text-muted-foreground truncate">Application de Gestion</p>
              </div>
            </div>
          </div>

          <nav className="p-4 flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin">
            {sections.map((section) => (
              <div key={section.key} data-tour={`nav-${section.key}`} className="mb-6">
                {/* Titre de section : s'estompe et se replie en hauteur, sans saut. */}
                <p
                  aria-hidden={collapsed}
                  className={cn(
                    "px-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider overflow-hidden",
                    "transition-[opacity,height,margin] duration-300",
                    EASE,
                    collapsed ? "h-0 mb-0 opacity-0" : "h-4 mb-2 opacity-100"
                  )}
                >
                  {section.title}
                </p>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={closeMobileMenu}
                        aria-label={collapsed ? item.name : undefined}
                        title={collapsed ? item.name : undefined}
                        className={cn(
                          "flex items-center gap-3 h-10 px-3 rounded-lg text-sm transition-colors duration-200",
                          active
                            ? "bg-primary-soft text-primary font-semibold"
                            : "text-muted-foreground font-medium hover:bg-secondary hover:text-foreground"
                        )}
                      >
                        <item.icon className="w-5 h-5 flex-shrink-0" />
                        <span className={cn("flex-1", fadeText(collapsed))}>{item.name}</span>
                        {item.href === "/validations" && isAdmin && pendingApprovalsCount > 0 && !collapsed && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                            {pendingApprovalsCount > 99 ? "99+" : pendingApprovalsCount}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Déconnexion */}
          <div className="p-4 border-t border-border mt-auto">
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={() => {
                if (isLoggingOut) return;
                setIsLoggingOut(true);
                void logout();
              }}
              aria-label="Déconnexion"
              aria-busy={isLoggingOut || undefined}
              title={collapsed ? "Déconnexion" : undefined}
              className="w-full flex items-center gap-3 h-10 px-3 rounded-lg text-sm font-medium text-red-600 hover:bg-red-600 hover:text-white dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white transition-colors duration-200 disabled:opacity-60 disabled:pointer-events-none"
            >
              {isLoggingOut ? <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" /> : <LogOut className="w-5 h-5 flex-shrink-0" />}
              <span className={fadeText(collapsed)}>{isLoggingOut ? "Déconnexion..." : "Déconnexion"}</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

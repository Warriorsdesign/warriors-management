"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, Loader2, LogOut, Settings, User as UserIcon, type LucideIcon } from "lucide-react";
import { useCan, useSession } from "@/lib/hooks/useSession";
import { logout } from "@/lib/auth/logout";
import { ColorModeSwitch } from "@/components/ui/color-mode-switch";
import { cn } from "@/lib/utils";

interface MenuLink {
  label: string;
  href: string;
  icon: LucideIcon;
}

const itemClass =
  "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus:outline-none focus-visible:bg-secondary focus-visible:text-foreground";

export function UserMenu() {
  const { user } = useSession();
  const canReadOrg = useCan("organization", "read");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const links: MenuLink[] = [
    { label: "Mon profil", href: "/settings?tab=profile", icon: UserIcon },
    ...(canReadOrg ? [{ label: "Abonnement", href: "/settings?tab=subscription", icon: CreditCard }] : []),
    { label: "Paramètres", href: "/settings", icon: Settings },
  ];

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  // Fermeture au changement de page.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Fermeture au clic extérieur.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Gestion de l'inertie hors ouverture et focus sur la première entrée à l'ouverture.
  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    el.inert = !open;
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      el.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        setOpen(false);
        break;
      case "ArrowDown":
        event.preventDefault();
        items[(index + 1) % items.length].focus();
        break;
      case "ArrowUp":
        event.preventDefault();
        items[(index - 1 + items.length) % items.length].focus();
        break;
      case "Home":
        event.preventDefault();
        items[0].focus();
        break;
      case "End":
        event.preventDefault();
        items[items.length - 1].focus();
        break;
    }
  };

  const handleButtonKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" && !open) {
      event.preventDefault();
      setOpen(true);
    }
  };

  const initials = user ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase() : "U";
  const fullName = user ? `${user.firstName} ${user.lastName}` : "";

  return (
    <div ref={containerRef} className="relative ml-1 md:ml-2 flex-shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        onKeyDown={handleButtonKeyDown}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="user-menu"
        aria-label="Menu du compte"
        className={cn(
          "w-8 h-8 rounded-full flex items-center justify-center transition-[transform,box-shadow] duration-150 ease-out active:scale-95 motion-reduce:active:scale-100 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          open && "ring-2 ring-ring ring-offset-2"
        )}
      >
        {user?.avatarUrl ? (
          <span className="relative w-8 h-8 rounded-full overflow-hidden bg-white block">
            <Image src={user.avatarUrl} alt="" fill unoptimized className="object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          </span>
        ) : (
          <span className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold">
            {initials}
          </span>
        )}
      </button>

      <div
        ref={menuRef}
        id="user-menu"
        role="menu"
        aria-label="Menu du compte"
        aria-hidden={!open}
        data-open={open ? "true" : "false"}
        onKeyDown={handleMenuKeyDown}
        className="user-menu-panel absolute right-0 top-full mt-3 w-[272px] bg-card border border-border rounded-2xl shadow-lg p-2 z-50"
      >
        {user && (
          <div className="px-3 py-2.5 mb-1 border-b border-border">
            <p className="text-sm font-semibold text-foreground truncate">{fullName}</p>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </div>
        )}

        {links.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className={itemClass}>
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
          </Link>
        ))}

        <div className="my-1 border-t border-border" role="separator" />

        <div className="px-2 pt-1 pb-1.5">
          <p className="px-1 pb-1.5 text-[11px] font-medium text-muted-foreground">Thème</p>
          <ColorModeSwitch variant="compact" />
        </div>

        <div className="my-1 border-t border-border" role="separator" />

        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={isLoggingOut}
          aria-busy={isLoggingOut || undefined}
          onClick={() => {
            if (isLoggingOut) return;
            setIsLoggingOut(true);
            void logout();
          }}
          className={cn(
            itemClass,
            "text-red-600 hover:bg-red-600 hover:text-white focus-visible:bg-red-600 focus-visible:text-white dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white dark:focus-visible:bg-red-600 dark:focus-visible:text-white disabled:opacity-60 disabled:pointer-events-none"
          )}
        >
          {isLoggingOut ? <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" /> : <LogOut className="w-4 h-4 flex-shrink-0" />}
          {isLoggingOut ? "Déconnexion..." : "Déconnexion"}
        </button>
      </div>
    </div>
  );
}

"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { Toast } from "@/components/ui/toast";
import { GlobalErrorModal } from "@/components/ui/GlobalErrorModal";
import { OnboardingBanner } from "@/components/onboarding/OnboardingBanner";
import { PageAccessGuard } from "@/components/auth/PageAccessGuard";
import { ThemeReset, ThemeSync } from "@/components/layout/ThemeSync";
import { ProductTour } from "@/components/tour/ProductTour";

export function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = pathname === "/login" || pathname === "/essai";
  const isAdminPath = pathname.startsWith("/admin");
  const isFullScreen = pathname === "/onboarding" || pathname === "/change-password";

  // Assistant de configuration et changement obligatoire du mot de passe : plein écran
  // (sans sidebar/topbar) mais avec les retours UI globaux.
  if (isFullScreen) {
    return (
      <>
        <ThemeSync />
        {children}
        <Toast />
        <GlobalErrorModal />
      </>
    );
  }

  if (isAuthPage || isAdminPath) {
    return (
      <main className="flex-1 min-h-screen">
        <ThemeReset />
        {children}
        <GlobalErrorModal />
      </main>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <ThemeSync />
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 bg-[#E0E0E0] dark:bg-background">
        <Topbar />
        <main className="flex-1 p-4 sm:p-6 lg:px-12 lg:py-10 overflow-x-hidden">
          <OnboardingBanner />
          <PageAccessGuard>{children}</PageAccessGuard>
        </main>
      </div>
      <Toast />
      <GlobalErrorModal />
      <ProductTour />
    </div>
  );
}

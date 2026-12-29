import type { Metadata } from "next";
import { headers } from "next/headers";
import { Outfit } from "next/font/google";
import "./globals.css";
import { LayoutWrapper } from "@/components/layout/LayoutWrapper";
import { SWRProvider } from "@/components/providers/SWRProvider";
import { FormValidationBridge } from "@/components/providers/FormValidationBridge";
import { THEME_BOOTSTRAP } from "@/lib/config/themes";

const outfit = Outfit({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Warriors Management",
  description: "Le suivi des inscriptions, des paiements et de l'activité des centres de formation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isPublicSite = headers().get("x-wm-public-site") === "1";

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content={isPublicSite ? "light" : "light dark"} />
        {/* Mode clair/sombre et couleur de l'organisation remis avant le premier affichage. */}
        {!isPublicSite && <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />}
      </head>
      <body className={outfit.className}>
        <SWRProvider>
          <FormValidationBridge />
          {/* Site public (landing, essai, informations légales) : sans menu ni barre de l'application. */}
          {isPublicSite ? children : <LayoutWrapper>{children}</LayoutWrapper>}
        </SWRProvider>
      </body>
    </html>
  );
}

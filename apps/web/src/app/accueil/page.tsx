import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = {
  title: "Warriors Management · Le suivi de votre centre de formation",
  description:
    "Inscriptions, départs, paiements et dépenses au même endroit. Essayez Warriors Management gratuitement, sans engagement.",
  openGraph: {
    title: "Warriors Management",
    description: "Sachez chaque jour ce qui se passe dans votre centre de formation.",
    locale: "fr_FR",
    type: "website",
  },
};

export default function AccueilPage() {
  return <Landing />;
}

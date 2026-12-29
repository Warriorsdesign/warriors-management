import React, { Suspense } from "react";
import type { Metadata } from "next";
import { AuthExperience } from "@/components/auth/AuthSplitLayout";

export const metadata: Metadata = {
  title: "Essayer gratuitement · Warriors Management",
  description: "Créez l'espace de votre centre de formation et découvrez votre tableau de bord avec vos propres données.",
};

export default function EssaiPage() {
  return (
    <Suspense>
      <AuthExperience initialMode="signup" />
    </Suspense>
  );
}

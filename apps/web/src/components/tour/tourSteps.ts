import type { SessionPermissions } from "@/lib/api/types";

export type TourStepIcon = "sparkles" | "dashboard" | "gestion" | "finances" | "admin" | "topbar";

export interface TourStep {
  id: string;
  selector?: string;
  placement: "center" | "right" | "bottom";
  title: string;
  description: string;
  requiresSidebar?: boolean;
  icon: TourStepIcon;
}

export interface BuildTourStepsInput {
  firstName?: string | null;
  organizationName?: string | null;
  permissions?: SessionPermissions;
}

export function buildTourSteps({ firstName, organizationName, permissions }: BuildTourStepsInput): TourStep[] {
  const greetingName = firstName?.trim();
  const orgLabel = organizationName?.trim() || "votre établissement";
  const hasFinances = Boolean(
    permissions?.payments?.read || permissions?.expenses?.read || permissions?.reports?.read
  );

  const steps: TourStep[] = [
    {
      id: "welcome",
      placement: "center",
      title: greetingName ? `Bienvenue, ${greetingName} !` : "Bienvenue dans votre espace !",
      description: `Découvrez l'essentiel de ${orgLabel} en quelques secondes. Cette visite rapide vous montre où retrouver chaque module au quotidien.`,
      icon: "sparkles",
    },
    {
      id: "pilotage",
      selector: '[data-tour="nav-pilotage"]',
      placement: "right",
      requiresSidebar: true,
      title: "Pilotage et tableau de bord",
      description:
        "Le tableau de bord rassemble vos indicateurs clés en un coup d'œil : effectifs étudiants, évolution de l'activité et alertes importantes.",
      icon: "dashboard",
    },
    {
      id: "gestion",
      selector: '[data-tour="nav-gestion"]',
      placement: "right",
      requiresSidebar: true,
      title: "Gestion pédagogique",
      description:
        "La section Gestion centralise le suivi quotidien de vos étudiants, vos formations, vos classes et prochainement votre personnel.",
      icon: "gestion",
    },
  ];

  if (hasFinances) {
    steps.push({
      id: "finances",
      selector: '[data-tour="nav-finances"]',
      placement: "right",
      requiresSidebar: true,
      title: "Suivi financier",
      description:
        "La section Finances regroupe les paiements et reçus séquentiels, les dépenses ainsi que les rapports analytiques de votre activité.",
      icon: "finances",
    });
  }

  steps.push(
    {
      id: "administration",
      selector: '[data-tour="nav-administration"]',
      placement: "right",
      requiresSidebar: true,
      title: "Administration et paramètres",
      description:
        "La section Administration vous permet de gérer vos centres, les comptes utilisateurs, les rôles et les préférences de votre organisation.",
      icon: "admin",
    },
    {
      id: "topbar",
      selector: '[data-tour="topbar-controls"]',
      placement: "bottom",
      title: "Barre d'outils et profil",
      description:
        "Retrouvez ici le filtre par centre lorsque vous en avez plusieurs, l'export rapide et le menu de votre avatar pour gérer votre profil et vos paramètres.",
      icon: "topbar",
    }
  );

  return steps;
}

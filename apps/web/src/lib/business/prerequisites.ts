import type { PermissionResource } from "@/lib/auth/permissionCatalog";

export type PrerequisiteTarget = "formation" | "class" | "student" | "payment" | "expense";
export type PrerequisiteKind = "center" | "formation" | "class" | "open_class" | "student";
export type OnboardingPrereqStep = "centers" | "formations" | "classes";

export interface PrerequisiteIssue {
  missing: PrerequisiteKind;
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  onboardingStep?: OnboardingPrereqStep;
  requiredPermission: { resource: PermissionResource; action: "write" };
  noPermissionHint: string;
}

export interface PrerequisiteCounts {
  isLoading?: boolean;
  centers?: number;
  formations?: number;
  classes?: number;
  openClasses?: number;
  students?: number;
}

function centerIssue(description: string): PrerequisiteIssue {
  return {
    missing: "center",
    title: "Aucun centre disponible",
    description,
    actionLabel: "Créer un centre",
    href: "/centers",
    onboardingStep: "centers",
    requiredPermission: { resource: "centers", action: "write" },
    noPermissionHint: "Contactez un administrateur afin qu'il crée d'abord un centre.",
  };
}

function formationIssue(description: string): PrerequisiteIssue {
  return {
    missing: "formation",
    title: "Aucune formation disponible",
    description,
    actionLabel: "Créer une formation",
    href: "/formations",
    onboardingStep: "formations",
    requiredPermission: { resource: "formations", action: "write" },
    noPermissionHint: "Contactez un utilisateur autorisé afin qu'il crée d'abord une formation.",
  };
}

function classIssue(description: string): PrerequisiteIssue {
  return {
    missing: "class",
    title: "Aucune classe disponible",
    description,
    actionLabel: "Créer une classe",
    href: "/classes",
    onboardingStep: "classes",
    requiredPermission: { resource: "classes", action: "write" },
    noPermissionHint: "Contactez un utilisateur autorisé afin qu'il crée d'abord une classe.",
  };
}

function openClassIssue(): PrerequisiteIssue {
  return {
    missing: "open_class",
    title: "Aucune classe ouverte",
    description:
      "Toutes vos classes existantes sont actuellement complètes ou clôturées. Ouvrez une nouvelle classe ou augmentez la capacité d'une classe existante avant d'inscrire un étudiant.",
    actionLabel: "Gérer les classes",
    href: "/classes",
    onboardingStep: "classes",
    requiredPermission: { resource: "classes", action: "write" },
    noPermissionHint: "Contactez un utilisateur autorisé afin qu'il ouvre une nouvelle classe.",
  };
}

function studentIssue(): PrerequisiteIssue {
  return {
    missing: "student",
    title: "Aucun étudiant enregistré",
    description:
      "Un paiement doit être rattaché à un étudiant. Inscrivez d'abord au moins un étudiant pour pouvoir enregistrer un encaissement.",
    actionLabel: "Inscrire un étudiant",
    href: "/students",
    requiredPermission: { resource: "students", action: "write" },
    noPermissionHint: "Contactez un utilisateur autorisé afin qu'il inscrive d'abord un étudiant.",
  };
}

/**
 * Résout le premier prérequis métier manquant selon la chaîne :
 * Centre -> Formation -> Classe (ouverte) -> Étudiant -> Paiement
 * Centre -> Dépense
 */
export function resolvePrerequisite(
  target: PrerequisiteTarget,
  counts: PrerequisiteCounts
): PrerequisiteIssue | null {
  if (counts.isLoading) return null;

  const centers = counts.centers ?? 0;
  const formations = counts.formations ?? 0;
  const classes = counts.classes ?? 0;
  const openClasses = counts.openClasses ?? 0;
  const students = counts.students ?? 0;

  if (target === "expense") {
    if (centers === 0) {
      return centerIssue(
        "Une dépense doit être rattachée à un centre. Créez d'abord au moins un centre avant d'enregistrer une dépense."
      );
    }
    return null;
  }

  if (centers === 0) {
    const labelMap: Record<Exclude<PrerequisiteTarget, "expense">, string> = {
      formation: "Une formation doit être rattachée à au moins un centre. Créez d'abord un centre pour continuer.",
      class: "Une classe appartient à un centre et à une formation. Créez d'abord au moins un centre pour continuer.",
      student: "Pour inscrire un étudiant, vous devez d'abord créer un centre, une formation et une classe ouverte.",
      payment: "Pour enregistrer un paiement, vous devez d'abord créer un centre, une formation, une classe et un étudiant.",
    };
    return centerIssue(labelMap[target]);
  }

  if (target === "formation") return null;

  if (formations === 0) {
    const labelMap: Record<"class" | "student" | "payment", string> = {
      class: "Une classe doit être rattachée à une formation. Créez d'abord au moins une formation pour continuer.",
      student: "Pour inscrire un étudiant, créez d'abord au moins une formation puis une classe ouverte.",
      payment: "Pour enregistrer un paiement, créez d'abord une formation, une classe et un étudiant.",
    };
    return formationIssue(labelMap[target]);
  }

  if (target === "class") return null;

  if (classes === 0) {
    const labelMap: Record<"student" | "payment", string> = {
      student: "Chaque étudiant doit être rattaché à une classe ouverte. Créez d'abord au moins une classe pour continuer.",
      payment: "Pour enregistrer un paiement, créez d'abord une classe et inscrivez au moins un étudiant.",
    };
    return classIssue(labelMap[target]);
  }

  if (target === "student") {
    if (openClasses === 0) return openClassIssue();
    return null;
  }

  if (target === "payment") {
    if (students === 0) return studentIssue();
    return null;
  }

  return null;
}

import Link from "next/link";
import { ArrowLeft, Briefcase, Clock } from "lucide-react";

export default function StaffPage() {
  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Personnel</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Gestion des formateurs et du personnel administratif.
        </p>
      </div>

      <div className="bg-card border border-border rounded-xl p-10 sm:p-14 flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-primary-soft text-primary flex items-center justify-center mb-5">
          <Briefcase className="w-8 h-8" />
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-soft text-primary text-xs font-semibold mb-4">
          <Clock className="w-3.5 h-3.5" />
          Bientôt disponible
        </span>

        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Fonctionnalité à venir
        </h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-md leading-relaxed">
          Ce module est en cours de préparation. Il vous permettra bientôt de suivre vos
          formateurs, votre personnel administratif et leurs affectations par centre et par classe.
        </p>

        <Link
          href="/"
          className="mt-7 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour au tableau de bord
        </Link>
      </div>
    </div>
  );
}

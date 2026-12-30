import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { TenantClient } from '@/lib/db-types';
import {
  classGroups,
  expenses as expensesTable,
  formationCenters,
  formations as formationsTable,
  payments as paymentsTable,
  paymentSchedules,
  students as studentsTable,
} from '@/lib/db/schema';
import { withLiveStatus, type Installment } from './paymentSchedule';
import { dayKey, periodDays, type ResolvedPeriod } from '@/lib/api/periodRange';

const INACTIVE_STATUSES = ['formation_terminee', 'abandonne'];

function inRange(date: Date, from: Date, to: Date): boolean {
  return date >= from && date <= to;
}

function daysBetween(a: Date, b: Date): number {
  return Math.floor((a.getTime() - b.getTime()) / (1000 * 60 * 60 * 24));
}

export async function getDashboardStats(
  tx: TenantClient,
  orgId: string,
  centerIds: string[],
  formationIds: string[],
  period: ResolvedPeriod,
  /** Formations visibles dans le périmètre de centres de l'utilisateur (voir CenterScope.formation). */
  formationScope: string[] | null = null,
  /**
   * Indicateurs financiers autorisés (permission "dashboard.finance"). Sinon, paiements,
   * dépenses et échéanciers ne sont pas lus : tous les montants valent 0, les listes sont vides
   * et financeVisible = false (l'interface masque ces blocs).
   */
  includeFinance = true
) {
  const now = new Date();

  // Note: les dépenses n'ont pas de formation associée (seulement un centre) - le filtre
  // formation ne s'applique donc qu'aux requêtes qui passent par un étudiant/classe.
  const classFilters = [
    ...(centerIds.length ? [inArray(classGroups.centerId, centerIds)] : []),
    ...(formationIds.length ? [inArray(classGroups.formationId, formationIds)] : []),
  ];

  const [payments, expenses, students, schedules, formations] = await Promise.all([
    includeFinance
      ? tx.select({
        payment: paymentsTable,
        studentFirstName: studentsTable.firstName,
        studentLastName: studentsTable.lastName,
        studentArchivedAt: studentsTable.archivedAt,
      }).from(paymentsTable)
        .innerJoin(studentsTable, eq(studentsTable.id, paymentsTable.studentId))
        .innerJoin(classGroups, eq(classGroups.id, studentsTable.classId))
        .where(and(eq(paymentsTable.organizationId, orgId), isNull(paymentsTable.archivedAt), ...classFilters))
        .orderBy(desc(paymentsTable.date)).then((rows) => rows.map((row) => ({
          ...row.payment,
          studentName: `${row.studentFirstName} ${row.studentLastName}`,
          studentArchived: Boolean(row.studentArchivedAt),
        })))
      : Promise.resolve([]),
    includeFinance
      ? tx.select().from(expensesTable).where(and(
        eq(expensesTable.organizationId, orgId),
        isNull(expensesTable.archivedAt),
        ...(centerIds.length ? [inArray(expensesTable.centerId, centerIds)] : []),
      ))
      : Promise.resolve([]),
    tx.select({
      student: studentsTable,
      formationId: classGroups.formationId,
      formationName: formationsTable.name,
    }).from(studentsTable)
      .innerJoin(classGroups, eq(classGroups.id, studentsTable.classId))
      .leftJoin(formationsTable, eq(formationsTable.id, classGroups.formationId))
      .where(and(eq(studentsTable.organizationId, orgId), isNull(studentsTable.archivedAt), ...classFilters))
      .then((rows) => rows.map((row) => ({
        ...row.student,
        classGroup: { formationId: row.formationId, formation: row.formationName ? { name: row.formationName } : null },
      }))),
    includeFinance
      ? tx.select({ schedule: paymentSchedules, studentStatus: studentsTable.currentStatus }).from(paymentSchedules)
        .innerJoin(studentsTable, eq(studentsTable.id, paymentSchedules.studentId))
        .innerJoin(classGroups, eq(classGroups.id, studentsTable.classId))
        .where(and(eq(paymentSchedules.organizationId, orgId), isNull(studentsTable.archivedAt), ...classFilters))
        .then((rows) => rows.map((row) => withLiveStatus(row.schedule, now, row.studentStatus)))
      : Promise.resolve([]),
    formationScope?.length
      ? tx.selectDistinct({ id: formationsTable.id, name: formationsTable.name }).from(formationsTable)
        .innerJoin(formationCenters, eq(formationCenters.formationId, formationsTable.id))
        .where(and(eq(formationsTable.organizationId, orgId), isNull(formationsTable.archivedAt), inArray(formationCenters.centerId, formationScope)))
      : tx.select({ id: formationsTable.id, name: formationsTable.name }).from(formationsTable)
        .where(and(eq(formationsTable.organizationId, orgId), isNull(formationsTable.archivedAt))),
  ]);

  const studentById = new Map(students.map((s) => [s.id, s]));
  const formationNameFor = (studentId: string): string => studentById.get(studentId)?.classGroup?.formation?.name ?? '';

  // --- Finances de la période sélectionnée, + delta vs période équivalente précédente ---
  const revenue = payments.filter((p) => inRange(p.date, period.from, period.to)).reduce((s, p) => s + p.amount, 0);
  const expensesInPeriod = expenses.filter((e) => inRange(e.date, period.from, period.to)).reduce((s, e) => s + e.amount, 0);
  const netIncome = revenue - expensesInPeriod;
  const netMarginPercent = revenue > 0 ? (netIncome / revenue) * 100 : 0;

  const prevRevenue = payments.filter((p) => inRange(p.date, period.prevFrom, period.prevTo)).reduce((s, p) => s + p.amount, 0);
  const prevExpenses = expenses.filter((e) => inRange(e.date, period.prevFrom, period.prevTo)).reduce((s, e) => s + e.amount, 0);
  const revenueDelta = revenue - prevRevenue;
  const expensesDelta = expensesInPeriod - prevExpenses;

  const activeStudents = students.filter((s) => !INACTIVE_STATUSES.includes(s.currentStatus)).length;
  const totalStudents = students.length;

  const totalToCollect = schedules.reduce((sum, s) => sum + s.remainingAmount, 0);
  const totalPaidAllTime = schedules.reduce((sum, s) => sum + s.paidAmount, 0);
  const recoveryRate =
    totalPaidAllTime + totalToCollect > 0 ? (totalPaidAllTime / (totalPaidAllTime + totalToCollect)) * 100 : 0;

  const lateSchedules = schedules.filter((s) => s.status === 'en_retard');
  const totalLateAmount = lateSchedules.reduce((sum, s) => sum + s.remainingAmount, 0);
  const totalLateInstallments = lateSchedules.reduce((count, s) => {
    const installments = s.installments as Installment[] | null;
    if (!installments) return count + 1;
    return count + installments.filter((i) => i.status === 'en_retard').length;
  }, 0);

  // --- Impayés par ancienneté (0-30/30-60/60+ jours de retard) ---
  const overdueBuckets: Record<'0-30' | '30-60' | '60+', number> = { '0-30': 0, '30-60': 0, '60+': 0 };
  const latePayments = lateSchedules.flatMap((s) => {
    const student = studentById.get(s.studentId);
    const installments = (s.installments as Installment[] | null) ?? [];
    return installments
      .filter((i) => i.status === 'en_retard')
      .map((i) => {
        const daysLate = daysBetween(now, new Date(i.dueDate));
        const bucket: '0-30' | '30-60' | '60+' = daysLate <= 30 ? '0-30' : daysLate <= 60 ? '30-60' : '60+';
        overdueBuckets[bucket] += i.amount;
        return {
          studentId: s.studentId,
          firstName: student?.firstName ?? '',
          lastName: student?.lastName ?? '',
          matricule: student?.matricule ?? '',
          formationName: formationNameFor(s.studentId),
          dueDate: i.dueDate,
          amount: i.amount,
        };
      });
  });
  const overdueByAge = (['0-30', '30-60', '60+'] as const).map((bucket) => ({ bucket, amount: overdueBuckets[bucket] }));

  // --- Échéances des 7 prochains jours ---
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const upcomingDue = schedules
    .flatMap((s) => {
      const student = studentById.get(s.studentId);
      const installments = (s.installments as Installment[] | null) ?? [];
      return installments
        .filter((i) => i.status === 'a_jour' && new Date(i.dueDate) <= in7Days)
        .map((i) => ({
          studentId: s.studentId,
          firstName: student?.firstName ?? '',
          lastName: student?.lastName ?? '',
          matricule: student?.matricule ?? '',
          formationName: formationNameFor(s.studentId),
          dueDate: i.dueDate,
          amount: i.amount,
        }));
    })
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

  // --- Flux d'étudiants (période sélectionnée) ---
  // Entrée : inscription datée dans la période. Sortie : passage à un statut de sortie
  // (formation terminée, abandon) enregistré dans la période (historique de progression).
  const isEntry = (s: (typeof students)[number]) => inRange(s.enrollmentDate, period.from, period.to);
  const isExit = (s: (typeof students)[number]) => {
    const logs = (s.progressionLogs as { date: string; status: string }[] | null) ?? [];
    return logs.some((l) => INACTIVE_STATUSES.includes(l.status) && inRange(new Date(l.date), period.from, period.to));
  };

  const entries = students.filter(isEntry).length;
  const exits = students.filter(isExit).length;

  // --- Répartition par formation (fusion des anciens toCollectByFormation + studentFlow.byFormation) ---
  const formationBreakdown = formations.map((f) => {
    const inFormation = students.filter((s) => s.classGroup?.formationId === f.id);
    const studentIds = new Set(inFormation.map((s) => s.id));
    const resteAEncaisser = schedules
      .filter((s) => studentIds.has(s.studentId))
      .reduce((sum, s) => sum + s.remainingAmount, 0);
    const formationEntries = inFormation.filter(isEntry).length;
    const formationExits = inFormation.filter(isExit).length;

    return {
      formationId: f.id,
      name: f.name,
      entries: formationEntries,
      exits: formationExits,
      net: formationEntries - formationExits,
      effectif: inFormation.filter((s) => !INACTIVE_STATUSES.includes(s.currentStatus)).length,
      resteAEncaisser,
    };
  });

  // --- Dépenses par catégorie (période sélectionnée) ---
  const categoryTotals = new Map<string, number>();
  for (const e of expenses) {
    if (!inRange(e.date, period.from, period.to)) continue;
    categoryTotals.set(e.category, (categoryTotals.get(e.category) ?? 0) + e.amount);
  }
  const expensesByCategory = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  // --- Courbe financière jour par jour sur la période filtrée (mêmes filtres centre/formation
  // que les indicateurs). Calculée à partir des paiements/dépenses déjà chargés.
  const revenueByDay = new Map<string, number>();
  for (const p of payments) {
    if (!inRange(p.date, period.from, period.to)) continue;
    const key = dayKey(p.date, period.offsetMinutes);
    revenueByDay.set(key, (revenueByDay.get(key) ?? 0) + p.amount);
  }
  const expensesByDay = new Map<string, number>();
  for (const e of expenses) {
    if (!inRange(e.date, period.from, period.to)) continue;
    const key = dayKey(e.date, period.offsetMinutes);
    expensesByDay.set(key, (expensesByDay.get(key) ?? 0) + e.amount);
  }
  const financeSeries = periodDays(period, now).map(({ key, label, fullLabel }) => {
    const dayRevenue = revenueByDay.get(key) ?? 0;
    const dayExpenses = expensesByDay.get(key) ?? 0;
    return { day: key, label, fullLabel, revenue: dayRevenue, expenses: dayExpenses, net: dayRevenue - dayExpenses };
  });

  // --- Dernières transactions (paiements + dépenses fusionnés) ---
  const recentTransactions = [
    ...payments.map((p) => {
      return {
        id: p.id,
        type: 'payment' as const,
        label: p.studentName || 'Étudiant',
        subtitle: `Paiement${p.studentArchived ? ' (étudiant archivé)' : ''} · ${new Date(p.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}`,
        date: p.date,
        amount: p.amount,
      };
    }),
    ...expenses.map((e) => ({
      id: e.id,
      type: 'expense' as const,
      label: e.title,
      subtitle: `Dépense · ${new Date(e.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}`,
      date: e.date,
      amount: e.amount,
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  return {
    financeVisible: includeFinance,
    period: { from: period.from.toISOString(), to: period.to.toISOString(), label: period.label, prevLabel: period.prevLabel },
    activeStudents,
    totalStudents,
    studentFlow: { entries, exits, netBalance: entries - exits },
    revenue,
    revenueDelta,
    expenses: expensesInPeriod,
    expensesDelta,
    netIncome,
    netMarginPercent,
    recoveryRate,
    totalToCollect,
    totalLateAmount,
    totalLateInstallments,
    overdueByAge,
    upcomingDue,
    latePayments,
    formationBreakdown,
    expensesByCategory,
    financeSeries,
    recentTransactions,
  };
}

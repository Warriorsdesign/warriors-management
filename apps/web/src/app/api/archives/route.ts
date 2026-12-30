export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { withApiRoute } from '@/lib/api/handler';
import { classGroups, expenses, formations, payments, students, users } from '@/lib/db/schema';
import type { ArchivableResourceType } from '@/lib/business/approvals';

export const GET = withApiRoute(async (_req, { tx, orgId, searchParams }) => {
  const requestedType = searchParams.get('type') as ArchivableResourceType | null;
  const search = searchParams.get('search')?.trim().toLowerCase() ?? '';

  const [
    allUsers,
    archivedStudents,
    archivedPayments,
    archivedExpenses,
    archivedClasses,
    archivedFormations,
    archivedUsers,
  ] = await Promise.all([
    tx.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.organizationId, orgId)),
    tx.select({
      id: students.id, firstName: students.firstName, lastName: students.lastName,
      matricule: students.matricule, archivedAt: students.archivedAt, archivedById: students.archivedById,
      className: classGroups.name,
    }).from(students)
      .leftJoin(classGroups, eq(classGroups.id, students.classId))
      .where(and(eq(students.organizationId, orgId), isNotNull(students.archivedAt)))
      .orderBy(desc(students.archivedAt)),
    tx.select({
      id: payments.id, amount: payments.amount, receiptNumber: payments.receiptNumber,
      method: payments.method, date: payments.date, archivedAt: payments.archivedAt, archivedById: payments.archivedById,
      studentFirstName: students.firstName, studentLastName: students.lastName,
    }).from(payments)
      .leftJoin(students, eq(students.id, payments.studentId))
      .where(and(eq(payments.organizationId, orgId), isNotNull(payments.archivedAt)))
      .orderBy(desc(payments.archivedAt)),
    tx.select({
      id: expenses.id, title: expenses.title, amount: expenses.amount, category: expenses.category,
      archivedAt: expenses.archivedAt, archivedById: expenses.archivedById,
    }).from(expenses)
      .where(and(eq(expenses.organizationId, orgId), isNotNull(expenses.archivedAt)))
      .orderBy(desc(expenses.archivedAt)),
    tx.select({
      id: classGroups.id, name: classGroups.name, capacity: classGroups.capacity,
      formationName: formations.name, archivedAt: classGroups.archivedAt, archivedById: classGroups.archivedById,
    }).from(classGroups)
      .leftJoin(formations, eq(formations.id, classGroups.formationId))
      .where(and(eq(classGroups.organizationId, orgId), isNotNull(classGroups.archivedAt)))
      .orderBy(desc(classGroups.archivedAt)),
    tx.select({
      id: formations.id, name: formations.name, totalCost: formations.totalCost,
      duration: formations.duration, archivedAt: formations.archivedAt, archivedById: formations.archivedById,
    }).from(formations)
      .where(and(eq(formations.organizationId, orgId), isNotNull(formations.archivedAt)))
      .orderBy(desc(formations.archivedAt)),
    tx.select({
      id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email,
      roles: users.roles, archivedAt: users.archivedAt, archivedById: users.archivedById,
    }).from(users)
      .where(and(eq(users.organizationId, orgId), isNotNull(users.archivedAt)))
      .orderBy(desc(users.archivedAt)),
  ]);

  const userNameMap = new Map(allUsers.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
  const archivedBy = (id: string | null) => (id ? userNameMap.get(id) ?? null : null);

  const items = [
    ...archivedStudents.map((s) => ({
      id: s.id,
      resourceType: 'student' as const,
      title: `${s.firstName} ${s.lastName}`,
      subtitle: `${s.matricule}${s.className ? ` · ${s.className}` : ''}`,
      archivedAt: s.archivedAt,
      archivedByName: archivedBy(s.archivedById),
    })),
    ...archivedPayments.map((p) => ({
      id: p.id,
      resourceType: 'payment' as const,
      title: p.receiptNumber ?? 'Paiement',
      subtitle: `${p.studentFirstName ?? ''} ${p.studentLastName ?? ''} · ${new Intl.NumberFormat('fr-FR').format(p.amount)} FCFA · ${p.method}`.trim(),
      archivedAt: p.archivedAt,
      archivedByName: archivedBy(p.archivedById),
    })),
    ...archivedExpenses.map((e) => ({
      id: e.id,
      resourceType: 'expense' as const,
      title: e.title,
      subtitle: `${new Intl.NumberFormat('fr-FR').format(e.amount)} FCFA · ${e.category}`,
      archivedAt: e.archivedAt,
      archivedByName: archivedBy(e.archivedById),
    })),
    ...archivedClasses.map((c) => ({
      id: c.id,
      resourceType: 'class' as const,
      title: c.name,
      subtitle: `${c.formationName ?? 'Formation'} · Capacité ${c.capacity}`,
      archivedAt: c.archivedAt,
      archivedByName: archivedBy(c.archivedById),
    })),
    ...archivedFormations.map((f) => ({
      id: f.id,
      resourceType: 'formation' as const,
      title: f.name,
      subtitle: `${f.duration} mois · ${new Intl.NumberFormat('fr-FR').format(f.totalCost)} FCFA`,
      archivedAt: f.archivedAt,
      archivedByName: archivedBy(f.archivedById),
    })),
    ...archivedUsers.map((u) => ({
      id: u.id,
      resourceType: 'user' as const,
      title: `${u.firstName} ${u.lastName}`,
      subtitle: `${u.email} · ${u.roles.join(', ')}`,
      archivedAt: u.archivedAt,
      archivedByName: archivedBy(u.archivedById),
    })),
  ];

  const counts = {
    student: archivedStudents.length,
    payment: archivedPayments.length,
    expense: archivedExpenses.length,
    class: archivedClasses.length,
    formation: archivedFormations.length,
    user: archivedUsers.length,
  };

  const filtered = items
    .filter((item) => (!requestedType ? true : item.resourceType === requestedType))
    .filter((item) => {
      if (!search) return true;
      return item.title.toLowerCase().includes(search) || item.subtitle.toLowerCase().includes(search);
    })
    .sort((a, b) => new Date(b.archivedAt!).getTime() - new Date(a.archivedAt!).getTime());

  return NextResponse.json({ data: filtered, counts });
}, { allowedRoles: ['ADMIN'] });

export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { updateStudentSchema } from '@/lib/validation/students';
import { redactStudentFinance } from '@/lib/business/studentFinance';
import { assertCanMoveToClass } from '@/lib/business/studentClass';
import { withLiveStatus } from '@/lib/business/paymentSchedule';
import { students, classGroups, formations, centers, paymentSchedules, payments, users } from '@/lib/db/schema';
import { and, eq, desc, isNull } from 'drizzle-orm';
import { ApiError } from '@/lib/api/errors';
import {
  createApprovalRequest,
  extractReasonFromRequest,
  isAdminRoles,
  notifyAdmins,
} from '@/lib/business/approvals';

type Params = { id: string };

export const GET = withApiRoute<Params>(async (_req, { tx, orgId, scope, perms, params }) => {
  const [row] = await tx.select({ student: students, classGroup: classGroups, formation: formations, center: centers }).from(students)
    .innerJoin(classGroups, eq(classGroups.id, students.classId)).innerJoin(formations, eq(formations.id, classGroups.formationId)).innerJoin(centers, eq(centers.id, classGroups.centerId))
    .where(and(eq(students.id, params.id), eq(students.organizationId, orgId), isNull(students.archivedAt))).limit(1);
  const studentRow = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(studentRow.center.id);
  const scheduleRows = await tx.select().from(paymentSchedules).where(eq(paymentSchedules.studentId, studentRow.student.id)).limit(1);
  const paymentRows = perms.studentFinance === 'full'
    ? (await tx
      .select({
        payment: payments,
        recordedBy: { firstName: users.firstName, lastName: users.lastName },
      })
      .from(payments)
      .leftJoin(users, eq(users.id, payments.recordedById))
      .where(and(eq(payments.studentId, studentRow.student.id), isNull(payments.archivedAt)))
      .orderBy(desc(payments.date), desc(payments.createdAt))
    ).map((r) => ({
      ...r.payment,
      recordedBy: r.recordedBy?.firstName ? r.recordedBy : undefined,
    }))
    : [];
  const schedule = scheduleRows[0] ? withLiveStatus(scheduleRows[0], undefined, studentRow.student.currentStatus) : null;
  const student = { ...studentRow.student, classGroup: { ...studentRow.classGroup, formation: studentRow.formation, center: studentRow.center } };
  return NextResponse.json({ ...student, ...redactStudentFinance(schedule, paymentRows, perms.studentFinance) });
}, { permission: { resource: 'students', action: 'read' } });

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const body = updateStudentSchema.parse(await req.json());
  const [row] = await tx.select().from(students).where(and(eq(students.id, params.id), eq(students.organizationId, orgId), isNull(students.archivedAt))).limit(1);
  const student = await findOrgScopedOrThrow(async () => row);
  const [studentClass] = await tx.select({ centerId: classGroups.centerId, name: classGroups.name }).from(classGroups).where(and(eq(classGroups.id, student.classId), eq(classGroups.organizationId, orgId))).limit(1);
  if (!studentClass) throw new ApiError(404, "Classe introuvable.", "NOT_FOUND");
  scope.assertCenter(studentClass.centerId);
  let newClassName: string | null = null;
  if (body.classId && body.classId !== student.classId) {
    const [targetRow] = await tx.select().from(classGroups).where(and(eq(classGroups.id, body.classId), eq(classGroups.organizationId, orgId), isNull(classGroups.archivedAt))).limit(1);
    const target = await findOrgScopedOrThrow(async () => targetRow, 'Classe introuvable.');
    scope.assertCenter(target.centerId);
    await assertCanMoveToClass(tx, student, target);
    newClassName = target.name;
  }
  const { email, enrollmentDate, ...rest } = body;
  const dateChanged = enrollmentDate !== undefined && enrollmentDate !== student.enrollmentDate.toISOString().split('T')[0];
  const [updated] = await tx.update(students).set({ ...rest, ...(email !== undefined ? { email: email || null } : {}), ...(enrollmentDate !== undefined ? { enrollmentDate: new Date(enrollmentDate) } : {}) }).where(eq(students.id, student.id)).returning();

  // Notification informative non bloquante (M5) pour changement de classe ou date d'inscription
  if (!isAdminRoles(roles) && (newClassName || dateChanged)) {
    const [actor] = await tx.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, userId)).limit(1);
    const actorName = actor ? `${actor.firstName} ${actor.lastName}` : 'Un utilisateur';
    const changes: string[] = [];
    if (newClassName) changes.push(`classe : ${studentClass.name} → ${newClassName}`);
    if (dateChanged && enrollmentDate) changes.push(`date d'inscription → ${enrollmentDate}`);
    await notifyAdmins(tx, orgId, {
      actorId: userId,
      kind: 'info_alert',
      title: 'Modification dossier étudiant',
      message: `${actorName} a modifié ${student.firstName} ${student.lastName} (${changes.join(', ')}).`,
      href: `/students/${student.id}`,
    });
  }

  return NextResponse.json(updated);
}, { permission: { resource: 'students', action: 'write' } });

export const DELETE = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const [row] = await tx.select().from(students).where(and(eq(students.id, params.id), eq(students.organizationId, orgId), isNull(students.archivedAt))).limit(1);
  const student = await findOrgScopedOrThrow(async () => row);
  const [studentClass] = await tx.select({ centerId: classGroups.centerId, name: classGroups.name }).from(classGroups).where(and(eq(classGroups.id, student.classId), eq(classGroups.organizationId, orgId))).limit(1);
  if (!studentClass) throw new ApiError(404, "Classe introuvable.", "NOT_FOUND");
  scope.assertCenter(studentClass.centerId);

  if (!isAdminRoles(roles)) {
    const reason = await extractReasonFromRequest(req);
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'ARCHIVE_STUDENT',
      resourceType: 'student',
      resourceId: student.id,
      resourceLabel: `${student.firstName} ${student.lastName} (${student.matricule})`,
      snapshot: { matricule: student.matricule, className: studentClass.name, currentStatus: student.currentStatus },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande d'archivage envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  await tx.update(students).set({ archivedAt: new Date(), archivedById: userId }).where(eq(students.id, student.id));
  return NextResponse.json({ success: true, archived: true });
}, { permission: { resource: 'students', action: 'write' } });

import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { changeStatusSchema } from '@/lib/validation/students';
import { assertClassHasRoom, isActiveStatus } from '@/lib/business/classStatus';
import { assertStudentQuota } from '@/lib/business/studentQuota';
import { rebuildScheduleForStudent } from '@/lib/business/paymentSchedule';
import { students, classGroups, paymentSchedules } from '@/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { ApiError } from '@/lib/api/errors';
import { createApprovalRequest, isAdminRoles } from '@/lib/business/approvals';

type Params = { id: string };
type ProgressionLog = { id: string; date: string; status: string; level?: string | null; recordedBy: string; reason?: string };

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const body = changeStatusSchema.parse(await req.json());
  const [studentRow] = await tx.select().from(students).where(and(eq(students.id, params.id), eq(students.organizationId, orgId), isNull(students.archivedAt))).limit(1);
  const student = await findOrgScopedOrThrow(async () => studentRow);
  const [studentClass] = await tx.select({ centerId: classGroups.centerId }).from(classGroups).where(and(eq(classGroups.id, student.classId), eq(classGroups.organizationId, orgId))).limit(1);
  if (!studentClass) throw new ApiError(404, "Classe introuvable.", "NOT_FOUND");
  scope.assertCenter(studentClass.centerId);

  // Validation ADMIN obligatoire (M3) lorsqu'un non-ADMIN passe un étudiant en abandonné ou suspendu.
  if (!isAdminRoles(roles) && (body.status === 'abandonne' || body.status === 'suspendu') && body.status !== student.currentStatus) {
    const reason = (body.reason ?? body.motif ?? '').trim();
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'CHANGE_STUDENT_STATUS',
      resourceType: 'student',
      resourceId: student.id,
      resourceLabel: `${student.firstName} ${student.lastName} (${student.matricule})`,
      snapshot: { status: student.currentStatus },
      payload: { status: body.status, motif: body.motif ?? reason },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande de changement de statut envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  if (!isActiveStatus(student.currentStatus) && isActiveStatus(body.status)) {
    const [classGroup] = await tx.select().from(classGroups).where(and(eq(classGroups.id, student.classId), eq(classGroups.organizationId, orgId))).limit(1);
    if (!classGroup) throw new ApiError(404, 'Classe introuvable.', 'NOT_FOUND');
    await assertClassHasRoom(tx, classGroup, student.id);
    await assertStudentQuota(tx, orgId);
  }

  const existingLogs = (student.progressionLogs as ProgressionLog[] | null) ?? [];
  const newLog: ProgressionLog = {
    id: randomUUID(),
    date: new Date().toISOString(),
    status: body.status,
    level: student.currentLevel,
    recordedBy: userId,
    reason: body.motif,
  };

  const [updated] = await tx.update(students).set({
    currentStatus: body.status,
    progressionLogs: [newLog, ...existingLogs],
  }).where(eq(students.id, student.id)).returning();

  // Synchronise le statut de paiement avec le statut de l'étudiant (suspendu => paiement suspendu, et retour à la normale sinon).
  const [hasSchedule] = await tx
    .select({ id: paymentSchedules.id })
    .from(paymentSchedules)
    .where(and(eq(paymentSchedules.studentId, student.id), eq(paymentSchedules.organizationId, orgId)))
    .limit(1);
  if (hasSchedule) {
    await rebuildScheduleForStudent(tx, student.id, orgId);
  }

  return NextResponse.json(updated);
}, { permission: { resource: 'students', action: 'write' } });

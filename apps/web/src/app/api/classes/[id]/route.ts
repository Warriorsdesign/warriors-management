export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { ApiError } from '@/lib/api/errors';
import { classGroups, students } from '@/lib/db/schema';
import { and, eq, count, isNull } from 'drizzle-orm';
import { updateClassSchema } from '@/lib/validation/classes';
import { computeClassStatus, getActiveStudentsForClass } from '@/lib/business/classStatus';
import {
  createApprovalRequest,
  extractReasonFromRequest,
  isAdminRoles,
} from '@/lib/business/approvals';

type Params = { id: string };

export const GET = withApiRoute<Params>(async (_req, { tx, orgId, scope, params }) => {
  const [row] = await tx.select().from(classGroups).where(and(eq(classGroups.id, params.id), eq(classGroups.organizationId, orgId), isNull(classGroups.archivedAt))).limit(1);
  const classGroup = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(classGroup.centerId);
  const enrolledCount = await getActiveStudentsForClass(tx, classGroup.id);
  return NextResponse.json({
    ...classGroup,
    enrolledCount,
    status: computeClassStatus(classGroup.status, classGroup.capacity, enrolledCount),
  });
}, { permission: { resource: 'classes', action: 'read' } });

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, scope, params }) => {
  const body = updateClassSchema.parse(await req.json());
  const [row] = await tx.select().from(classGroups).where(and(eq(classGroups.id, params.id), eq(classGroups.organizationId, orgId), isNull(classGroups.archivedAt))).limit(1);
  const classGroup = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(classGroup.centerId);
  const enrolledCount = await getActiveStudentsForClass(tx, classGroup.id);
  if (body.capacity !== undefined && body.capacity < enrolledCount) {
    throw new ApiError(
      409,
      `La capacité ne peut pas être inférieure au nombre d'étudiants déjà inscrits dans cette classe (${enrolledCount}).`,
      'CAPACITY_BELOW_ENROLLED',
      { enrolledCount }
    );
  }
  const [updated] = await tx.update(classGroups).set({
      ...body,
      startDate: body.startDate ? new Date(body.startDate) : undefined,
      endDate: body.endDate ? new Date(body.endDate) : undefined,
  }).where(eq(classGroups.id, classGroup.id)).returning();
  return NextResponse.json({
    ...updated,
    enrolledCount,
    status: computeClassStatus(updated.status, updated.capacity, enrolledCount),
  });
}, { permission: { resource: 'classes', action: 'write' } });

export const DELETE = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const [row] = await tx.select().from(classGroups).where(and(eq(classGroups.id, params.id), eq(classGroups.organizationId, orgId), isNull(classGroups.archivedAt))).limit(1);
  const classGroup = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(classGroup.centerId);
  const [studentRow] = await tx.select({ value: count() }).from(students).where(and(eq(students.classId, classGroup.id), isNull(students.archivedAt)));
  const studentsCount = Number(studentRow?.value ?? 0);
  if (studentsCount > 0) {
    throw new ApiError(
      409,
      `Cette classe contient ${studentsCount} étudiant(s) non archivé(s) : clôturez-la plutôt, ou changez d'abord ses étudiants de classe.`,
      'CLASS_HAS_STUDENTS'
    );
  }

  if (!isAdminRoles(roles)) {
    const reason = await extractReasonFromRequest(req);
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'ARCHIVE_CLASS',
      resourceType: 'class',
      resourceId: classGroup.id,
      resourceLabel: classGroup.name,
      snapshot: { capacity: classGroup.capacity, status: classGroup.status },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande d'archivage de la classe envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  await tx.update(classGroups).set({ archivedAt: new Date(), archivedById: userId }).where(eq(classGroups.id, classGroup.id));
  return NextResponse.json({ success: true, archived: true });
}, { permission: { resource: 'classes', action: 'write' } });

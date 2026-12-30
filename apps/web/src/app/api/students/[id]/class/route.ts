import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { ApiError } from '@/lib/api/errors';
import { changeClassSchema } from '@/lib/validation/students';
import { assertCanMoveToClass } from '@/lib/business/studentClass';
import { students, classGroups, users } from '@/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { isAdminRoles, notifyAdmins } from '@/lib/business/approvals';

type Params = { id: string };

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const body = changeClassSchema.parse(await req.json());
  const [studentRow] = await tx.select().from(students).where(and(eq(students.id, params.id), eq(students.organizationId, orgId), isNull(students.archivedAt))).limit(1);
  const student = await findOrgScopedOrThrow(async () => studentRow);
  const [studentClass] = await tx.select({ centerId: classGroups.centerId, name: classGroups.name }).from(classGroups).where(and(eq(classGroups.id, student.classId), eq(classGroups.organizationId, orgId))).limit(1);
  if (studentClass) scope.assertCenter(studentClass.centerId);
  const [classGroup] = await tx.select().from(classGroups).where(and(eq(classGroups.id, body.classId), eq(classGroups.organizationId, orgId), isNull(classGroups.archivedAt))).limit(1);
  if (!classGroup) throw new ApiError(400, 'Classe introuvable.', 'CLASS_NOT_FOUND');
  scope.assertCenter(classGroup.centerId);
  const moved = classGroup.id !== student.classId;
  if (moved) await assertCanMoveToClass(tx, student, classGroup);

  const [updated] = await tx.update(students).set({ classId: body.classId }).where(eq(students.id, student.id)).returning();

  if (!isAdminRoles(roles) && moved) {
    const [actor] = await tx.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, userId)).limit(1);
    const actorName = actor ? `${actor.firstName} ${actor.lastName}` : 'Un utilisateur';
    await notifyAdmins(tx, orgId, {
      actorId: userId,
      kind: 'info_alert',
      title: 'Changement de classe',
      message: `${actorName} a transféré ${student.firstName} ${student.lastName} de « ${studentClass?.name ?? '-'} » vers « ${classGroup.name} ».`,
      href: `/students/${student.id}`,
    });
  }

  return NextResponse.json(updated);
}, { permission: { resource: 'students', action: 'write' } });

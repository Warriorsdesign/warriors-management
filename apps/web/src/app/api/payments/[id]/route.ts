export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { updatePaymentSchema } from '@/lib/validation/payments';
import { assertPaymentFits, rebuildScheduleForStudent } from '@/lib/business/paymentSchedule';
import { payments, users, students, classGroups } from '@/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import {
  createApprovalRequest,
  extractReasonFromRequest,
  isAdminRoles,
} from '@/lib/business/approvals';

type Params = { id: string };

export const GET = withApiRoute<Params>(async (_req, { tx, orgId, scope, params }) => {
  const [paymentRow] = await tx.select({ payment: payments, recordedBy: users }).from(payments).leftJoin(users, eq(users.id, payments.recordedById)).where(and(eq(payments.id, params.id), eq(payments.organizationId, orgId), isNull(payments.archivedAt))).limit(1);
  const payment = await findOrgScopedOrThrow(async () => paymentRow ? { ...paymentRow.payment, recordedBy: paymentRow.recordedBy } : null);
  const [studentRow] = await tx.select({ centerId: classGroups.centerId }).from(students).innerJoin(classGroups, eq(classGroups.id, students.classId)).where(and(eq(students.id, payment.studentId), eq(students.organizationId, orgId))).limit(1);
  if (!studentRow) throw new Error("Étudiant introuvable.");
  scope.assertCenter(studentRow.centerId);
  return NextResponse.json(payment);
}, { permission: { resource: 'payments', action: 'read' } });

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const body = updatePaymentSchema.parse(await req.json());
  const { reason: rawReason, ...updates } = body;
  const [row] = await tx.select().from(payments).where(and(eq(payments.id, params.id), eq(payments.organizationId, orgId), isNull(payments.archivedAt))).limit(1);
  const payment = await findOrgScopedOrThrow(async () => row);
  const [studentRow] = await tx.select({ centerId: classGroups.centerId, firstName: students.firstName, lastName: students.lastName }).from(students).innerJoin(classGroups, eq(classGroups.id, students.classId)).where(and(eq(students.id, payment.studentId), eq(students.organizationId, orgId))).limit(1);
  if (!studentRow) throw new Error("Étudiant introuvable.");
  scope.assertCenter(studentRow.centerId);

  if (updates.amount !== undefined) await assertPaymentFits(tx, payment.studentId, orgId, updates.amount, payment.id);

  if (!isAdminRoles(roles)) {
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'UPDATE_PAYMENT',
      resourceType: 'payment',
      resourceId: payment.id,
      resourceLabel: `${payment.receiptNumber ?? 'Paiement'} — ${studentRow.firstName} ${studentRow.lastName}`,
      snapshot: {
        amount: payment.amount,
        method: payment.method,
        date: payment.date.toISOString().split('T')[0],
        motif: payment.motif ?? '',
        reference: payment.reference ?? '',
      },
      payload: {
        ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
        ...(updates.method !== undefined ? { method: updates.method } : {}),
        ...(updates.date !== undefined ? { date: updates.date } : {}),
        ...(updates.motif !== undefined ? { motif: updates.motif } : {}),
        ...(updates.reference !== undefined ? { reference: updates.reference } : {}),
      },
      reason: rawReason ?? '',
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande de modification du paiement envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  const [updated] = await tx.update(payments).set({
      ...updates,
      date: updates.date ? new Date(updates.date) : undefined,
  }).where(eq(payments.id, payment.id)).returning();

  const schedule = await rebuildScheduleForStudent(tx, payment.studentId, orgId);

  return NextResponse.json({ payment: updated, schedule });
}, { permission: { resource: 'payments', action: 'write' } });

export const DELETE = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const [row] = await tx.select().from(payments).where(and(eq(payments.id, params.id), eq(payments.organizationId, orgId), isNull(payments.archivedAt))).limit(1);
  const payment = await findOrgScopedOrThrow(async () => row);
  const [studentRow] = await tx.select({ centerId: classGroups.centerId, firstName: students.firstName, lastName: students.lastName }).from(students).innerJoin(classGroups, eq(classGroups.id, students.classId)).where(and(eq(students.id, payment.studentId), eq(students.organizationId, orgId))).limit(1);
  if (!studentRow) throw new Error("Étudiant introuvable.");
  scope.assertCenter(studentRow.centerId);

  if (!isAdminRoles(roles)) {
    const reason = await extractReasonFromRequest(req);
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'ARCHIVE_PAYMENT',
      resourceType: 'payment',
      resourceId: payment.id,
      resourceLabel: `${payment.receiptNumber ?? 'Paiement'} — ${studentRow.firstName} ${studentRow.lastName}`,
      snapshot: {
        amount: payment.amount,
        method: payment.method,
        date: payment.date.toISOString().split('T')[0],
      },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande d'archivage du paiement envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  await tx.update(payments).set({ archivedAt: new Date(), archivedById: userId }).where(eq(payments.id, payment.id));
  const schedule = await rebuildScheduleForStudent(tx, payment.studentId, orgId);

  return NextResponse.json({ success: true, archived: true, schedule });
}, { permission: { resource: 'payments', action: 'write' } });

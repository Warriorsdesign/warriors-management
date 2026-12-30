export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { updateExpenseSchema } from '@/lib/validation/expenses';
import { ApiError } from '@/lib/api/errors';
import { expenses, centers } from '@/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import {
  createApprovalRequest,
  extractReasonFromRequest,
  isAdminRoles,
} from '@/lib/business/approvals';

type Params = { id: string };

export const GET = withApiRoute<Params>(async (_req, { tx, orgId, scope, params }) => {
  const [row] = await tx.select().from(expenses).where(and(eq(expenses.id, params.id), eq(expenses.organizationId, orgId), isNull(expenses.archivedAt))).limit(1);
  const expense = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(expense.centerId);
  return NextResponse.json(expense);
}, { permission: { resource: 'expenses', action: 'read' } });

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const body = updateExpenseSchema.parse(await req.json());
  const { reason: rawReason, ...updates } = body;
  const [row] = await tx.select().from(expenses).where(and(eq(expenses.id, params.id), eq(expenses.organizationId, orgId), isNull(expenses.archivedAt))).limit(1);
  const expense = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(expense.centerId);
  if (updates.centerId) {
    scope.assertCenter(updates.centerId);
    const [center] = await tx.select({ id: centers.id }).from(centers).where(and(eq(centers.id, updates.centerId), eq(centers.organizationId, orgId))).limit(1);
    if (!center) throw new ApiError(400, 'Centre introuvable.', 'CENTER_NOT_FOUND');
  }

  if (!isAdminRoles(roles)) {
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'UPDATE_EXPENSE',
      resourceType: 'expense',
      resourceId: expense.id,
      resourceLabel: expense.title,
      snapshot: {
        title: expense.title,
        amount: expense.amount,
        category: expense.category,
        date: expense.date.toISOString().split('T')[0],
      },
      payload: {
        ...(updates.title !== undefined ? { title: updates.title } : {}),
        ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
        ...(updates.category !== undefined ? { category: updates.category } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.centerId !== undefined ? { centerId: updates.centerId } : {}),
        ...(updates.date !== undefined ? { date: updates.date } : {}),
      },
      reason: rawReason ?? '',
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande de modification de la dépense envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  const [updated] = await tx.update(expenses).set({ ...updates, date: updates.date ? new Date(updates.date) : undefined }).where(eq(expenses.id, expense.id)).returning();
  return NextResponse.json(updated);
}, { permission: { resource: 'expenses', action: 'write' } });

export const DELETE = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const [row] = await tx.select().from(expenses).where(and(eq(expenses.id, params.id), eq(expenses.organizationId, orgId), isNull(expenses.archivedAt))).limit(1);
  const expense = await findOrgScopedOrThrow(async () => row);
  scope.assertCenter(expense.centerId);

  if (!isAdminRoles(roles)) {
    const reason = await extractReasonFromRequest(req);
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'ARCHIVE_EXPENSE',
      resourceType: 'expense',
      resourceId: expense.id,
      resourceLabel: expense.title,
      snapshot: {
        amount: expense.amount,
        category: expense.category,
        date: expense.date.toISOString().split('T')[0],
      },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande d'archivage de la dépense envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  await tx.update(expenses).set({ archivedAt: new Date(), archivedById: userId }).where(eq(expenses.id, expense.id));
  return NextResponse.json({ success: true, archived: true });
}, { permission: { resource: 'expenses', action: 'write' } });

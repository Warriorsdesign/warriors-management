export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { withApiRoute } from '@/lib/api/handler';
import { adminNotifications, approvalRequests, users } from '@/lib/db/schema';
import { isAdminRoles } from '@/lib/business/approvals';

export const GET = withApiRoute(async (_req, { tx, orgId, userId, roles }) => {
  const rows = await tx
    .select({
      notification: adminNotifications,
      actorFirstName: users.firstName,
      actorLastName: users.lastName,
    })
    .from(adminNotifications)
    .leftJoin(users, eq(users.id, adminNotifications.actorId))
    .where(and(eq(adminNotifications.organizationId, orgId), eq(adminNotifications.recipientId, userId)))
    .orderBy(desc(adminNotifications.createdAt))
    .limit(40);

  const [unreadRow] = await tx
    .select({ value: count() })
    .from(adminNotifications)
    .where(
      and(
        eq(adminNotifications.organizationId, orgId),
        eq(adminNotifications.recipientId, userId),
        isNull(adminNotifications.readAt)
      )
    );

  let pendingApprovalsCount = 0;
  if (isAdminRoles(roles)) {
    const [pendingRow] = await tx
      .select({ value: count() })
      .from(approvalRequests)
      .where(and(eq(approvalRequests.organizationId, orgId), eq(approvalRequests.status, 'pending')));
    pendingApprovalsCount = Number(pendingRow?.value ?? 0);
  }

  const data = rows.map(({ notification, actorFirstName, actorLastName }) => ({
    ...notification,
    actorName: actorFirstName && actorLastName ? `${actorFirstName} ${actorLastName}` : null,
  }));

  return NextResponse.json({
    data,
    unreadCount: Number(unreadRow?.value ?? 0),
    pendingApprovalsCount,
  });
});

export const PATCH = withApiRoute(async (req, { tx, orgId, userId }) => {
  const body = (await req.json().catch(() => ({}))) as { id?: string; markAll?: boolean };
  const now = new Date();

  if (body.markAll) {
    await tx
      .update(adminNotifications)
      .set({ readAt: now })
      .where(
        and(
          eq(adminNotifications.organizationId, orgId),
          eq(adminNotifications.recipientId, userId),
          isNull(adminNotifications.readAt)
        )
      );
  } else if (body.id) {
    await tx
      .update(adminNotifications)
      .set({ readAt: now })
      .where(
        and(
          eq(adminNotifications.id, body.id),
          eq(adminNotifications.organizationId, orgId),
          eq(adminNotifications.recipientId, userId)
        )
      );
  }

  return NextResponse.json({ success: true });
});

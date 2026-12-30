export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { and, count, desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { withApiRoute } from '@/lib/api/handler';
import { approvalRequests, users } from '@/lib/db/schema';
import { isAdminRoles } from '@/lib/business/approvals';

export const GET = withApiRoute(async (_req, { tx, orgId, userId, roles, searchParams }) => {
  const isAdmin = isAdminRoles(roles);
  const statusFilter = searchParams.get('status')?.trim();

  const requester = alias(users, 'requester');
  const reviewer = alias(users, 'reviewer');

  const baseFilters = [eq(approvalRequests.organizationId, orgId)];
  if (!isAdmin) baseFilters.push(eq(approvalRequests.requestedById, userId));

  const countRows = await tx
    .select({ status: approvalRequests.status, value: count() })
    .from(approvalRequests)
    .where(and(...baseFilters))
    .groupBy(approvalRequests.status);

  const counts = { pending: 0, approved: 0, rejected: 0 };
  for (const row of countRows) {
    if (row.status === 'pending' || row.status === 'approved' || row.status === 'rejected') {
      counts[row.status] = Number(row.value ?? 0);
    }
  }

  const filters = [...baseFilters];
  if (statusFilter === 'pending' || statusFilter === 'approved' || statusFilter === 'rejected') {
    filters.push(eq(approvalRequests.status, statusFilter));
  }

  const rows = await tx
    .select({
      request: approvalRequests,
      requesterFirstName: requester.firstName,
      requesterLastName: requester.lastName,
      reviewerFirstName: reviewer.firstName,
      reviewerLastName: reviewer.lastName,
    })
    .from(approvalRequests)
    .leftJoin(requester, eq(requester.id, approvalRequests.requestedById))
    .leftJoin(reviewer, eq(reviewer.id, approvalRequests.reviewedById))
    .where(and(...filters))
    .orderBy(desc(approvalRequests.createdAt))
    .limit(100);

  const data = rows.map((r) => ({
    ...r.request,
    requestedByName: r.requesterFirstName && r.requesterLastName ? `${r.requesterFirstName} ${r.requesterLastName}` : 'Utilisateur',
    reviewedByName: r.reviewerFirstName && r.reviewerLastName ? `${r.reviewerFirstName} ${r.reviewerLastName}` : null,
  }));

  return NextResponse.json({ data, counts });
});

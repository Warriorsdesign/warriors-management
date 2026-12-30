import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { executeApprovalRequest } from '@/lib/business/approvals';

type Params = { id: string };

export const POST = withApiRoute<Params>(async (req, { tx, orgId, userId, params }) => {
  const body = (await req.json().catch(() => ({}))) as { reviewNote?: string };
  const updated = await executeApprovalRequest(tx, {
    orgId,
    reviewerId: userId,
    requestId: params.id,
    reviewNote: body.reviewNote,
  });
  return NextResponse.json({ success: true, request: updated });
}, { allowedRoles: ['ADMIN'] });

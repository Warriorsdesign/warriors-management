import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withApiRoute } from '@/lib/api/handler';
import { restoreArchivedResource, type ArchivableResourceType } from '@/lib/business/approvals';

const restoreSchema = z.object({
  resourceType: z.enum(['student', 'payment', 'expense', 'class', 'formation', 'user']),
  resourceId: z.string().min(1),
});

export const POST = withApiRoute(async (req, { tx, orgId, userId }) => {
  const body = restoreSchema.parse(await req.json());
  const result = await restoreArchivedResource(tx, {
    orgId,
    actorId: userId,
    resourceType: body.resourceType as ArchivableResourceType,
    resourceId: body.resourceId,
  });
  return NextResponse.json({ success: true, restored: result });
}, { allowedRoles: ['ADMIN'] });

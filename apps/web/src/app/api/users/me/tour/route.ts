export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { users } from '@/lib/db/schema';

const tourBodySchema = z.object({
  completed: z.boolean().default(true),
});

export const POST = withApiRoute(async (req, { tx, orgId, userId }) => {
  let completed = true;
  const rawText = await req.text();
  if (rawText.trim().length > 0) {
    const parsed = tourBodySchema.parse(JSON.parse(rawText));
    completed = parsed.completed;
  }

  const [selfRow] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.organizationId, orgId)))
    .limit(1);
  const self = await findOrgScopedOrThrow(async () => selfRow);

  const [updated] = await tx
    .update(users)
    .set({ tourCompletedAt: completed ? new Date() : null })
    .where(and(eq(users.id, self.id), eq(users.organizationId, orgId)))
    .returning({ tourCompletedAt: users.tourCompletedAt });

  return NextResponse.json({ tourCompletedAt: updated.tourCompletedAt });
});

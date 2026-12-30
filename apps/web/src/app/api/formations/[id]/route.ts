export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow } from '@/lib/db/scoped';
import { updateFormationSchema } from '@/lib/validation/formations';
import {
  regenerateLevels, assertFormationDeletable, assertFormationEditable, assertCentersKeepClasses,
  loadFormationCenters, toFormationDTO, type Level,
} from '@/lib/business/formations';
import { assertOrgCenters } from '@/lib/db/scoped';
import { formations, formationCenters } from '@/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import {
  createApprovalRequest,
  extractReasonFromRequest,
  isAdminRoles,
} from '@/lib/business/approvals';

type Params = { id: string };

export const GET = withApiRoute<Params>(async (_req, { tx, orgId, scope, params }) => {
  const [formationRow] = await tx.select().from(formations).where(and(eq(formations.id, params.id), eq(formations.organizationId, orgId), isNull(formations.archivedAt))).limit(1);
  const formation = await findOrgScopedOrThrow(async () => formationRow);
  const { centers: formationCenterList, centerCount } = await loadFormationCenters(tx, formation.id, scope);
  return NextResponse.json(toFormationDTO({ ...formation, centers: formationCenterList, centerCount }));
}, { permission: { resource: 'formations', action: 'read' } });

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const { centerIds, reason: rawReason, ...body } = updateFormationSchema.parse(await req.json());
  const [formationRow] = await tx.select().from(formations).where(and(eq(formations.id, params.id), eq(formations.organizationId, orgId), isNull(formations.archivedAt))).limit(1);
  const formation = await findOrgScopedOrThrow(async () => formationRow);
  await assertFormationEditable(tx, formation.id, scope);
  if (centerIds) {
    await assertOrgCenters(tx, orgId, centerIds);
    scope.assertAssignableCenters(centerIds);
    await assertCentersKeepClasses(tx, formation.id, centerIds);
  }

  // Validation ADMIN obligatoire (M4) lorsqu'un non-ADMIN modifie le coût total d'une formation.
  if (!isAdminRoles(roles) && body.totalCost !== undefined && body.totalCost !== formation.totalCost) {
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'UPDATE_FORMATION_COST',
      resourceType: 'formation',
      resourceId: formation.id,
      resourceLabel: formation.name,
      snapshot: { totalCost: formation.totalCost },
      payload: { totalCost: body.totalCost },
      reason: rawReason ?? '',
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande de modification du coût de la formation envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  const hasLevels = body.hasLevels ?? formation.hasLevels;
  const levelCount = body.levelCount ?? formation.levelCount ?? undefined;
  const levels = hasLevels && levelCount
    ? regenerateLevels(formation.levels as Level[] | null, levelCount)
    : formation.levels;

  const [updated] = await tx.update(formations).set({
    ...body,
    levels,
  }).where(eq(formations.id, formation.id)).returning();
  if (centerIds) {
    await tx.delete(formationCenters).where(eq(formationCenters.formationId, formation.id));
    await Promise.all(centerIds.map((centerId) => tx.insert(formationCenters).values({ formationId: formation.id, centerId })));
  }
  const { centers: formationCenterList, centerCount } = await loadFormationCenters(tx, updated.id, scope);
  return NextResponse.json(toFormationDTO({ ...updated, centers: formationCenterList, centerCount }));
}, { permission: { resource: 'formations', action: 'write' } });

export const DELETE = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, params }) => {
  const [formationRow] = await tx.select().from(formations).where(and(eq(formations.id, params.id), eq(formations.organizationId, orgId), isNull(formations.archivedAt))).limit(1);
  const formation = await findOrgScopedOrThrow(async () => formationRow);
  await assertFormationEditable(tx, formation.id, scope);
  await assertFormationDeletable(tx, formation.id);

  if (!isAdminRoles(roles)) {
    const reason = await extractReasonFromRequest(req);
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'ARCHIVE_FORMATION',
      resourceType: 'formation',
      resourceId: formation.id,
      resourceLabel: formation.name,
      snapshot: { totalCost: formation.totalCost, duration: formation.duration },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande d'archivage de la formation envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  await tx.update(formations).set({ archivedAt: new Date(), archivedById: userId }).where(eq(formations.id, formation.id));
  return NextResponse.json({ success: true, archived: true });
}, { permission: { resource: 'formations', action: 'write' } });

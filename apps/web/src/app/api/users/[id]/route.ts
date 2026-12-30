export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { findOrgScopedOrThrow, assertOrgCenters, assertOrgRoles } from '@/lib/db/scoped';
import { ApiError } from '@/lib/api/errors';
import { updateUserSchema } from '@/lib/validation/users';
import { assertCanAssignRoles } from '@/lib/auth/permissions';
import { users, centerUsers, centers } from '@/lib/db/schema';
import { and, eq, count, isNull, sql } from 'drizzle-orm';
import {
  createApprovalRequest,
  extractReasonFromRequest,
  isAdminRoles,
} from '@/lib/business/approvals';

type Params = { id: string };

export const GET = withApiRoute<Params>(async (_req, { tx, orgId, userId, scope, params }) => {
  const [row] = await tx.select().from(users).where(and(eq(users.id, params.id), eq(users.organizationId, orgId), isNull(users.archivedAt))).limit(1);
  const user = await findOrgScopedOrThrow(async () => row);
  const links = await tx.select({ id: centers.id, name: centers.name }).from(centerUsers).innerJoin(centers, eq(centers.id, centerUsers.centerId)).where(eq(centerUsers.userId, user.id));
  const visible = scope.centerIds === null ? links : links.filter((center) => scope.centerIds!.includes(center.id));
  if (scope.centerIds !== null && visible.length === 0 && user.id !== userId) throw new ApiError(404, "Utilisateur introuvable.", "NOT_FOUND");
  const response = { id: user.id, matricule: user.matricule, firstName: user.firstName, lastName: user.lastName, email: user.email, roles: user.roles, status: user.status, avatarUrl: user.avatarUrl, emailVerifiedAt: user.emailVerifiedAt, centers: visible };
  return NextResponse.json(response);
}, { permission: { resource: 'users', action: 'read' } });

/**
 * Un utilisateur ne peut ni modifier (rôles, statut, centres) ni supprimer son propre compte
 * depuis la gestion des utilisateurs : son profil se modifie via /api/users/me.
 */
function assertNotSelf(targetId: string, userId: string, action: string): void {
  if (targetId === userId) {
    throw new ApiError(403, `Vous ne pouvez pas ${action} votre propre compte. Utilisez « Mon Profil ».`, 'SELF_MANAGEMENT_FORBIDDEN');
  }
}

export const PATCH = withApiRoute<Params>(async (req, { tx, orgId, userId, scope, perms, params }) => {
  assertNotSelf(params.id, userId, 'modifier');
  const body = updateUserSchema.parse(await req.json());
  const [row] = await tx.select().from(users).where(and(eq(users.id, params.id), eq(users.organizationId, orgId), isNull(users.archivedAt))).limit(1);
  const user = await findOrgScopedOrThrow(async () => row);

  if (scope.centerIds !== null) {
    const targetLinks = await tx.select({ centerId: centerUsers.centerId }).from(centerUsers).where(eq(centerUsers.userId, user.id));
    if (!targetLinks.some((link) => scope.centerIds!.includes(link.centerId))) throw new ApiError(404, "Utilisateur introuvable.", "NOT_FOUND");
  }

  // Un non-administrateur ne gère que des comptes dont les droits n'excèdent pas les siens.
  await assertCanAssignRoles(tx, orgId, perms, user.roles);
  if (body.roles !== undefined) await assertCanAssignRoles(tx, orgId, perms, body.roles);

  if (body.matricule !== undefined && body.matricule !== user.matricule) {
    throw new ApiError(400, 'Le matricule ne peut pas être modifié.', 'MATRICULE_IMMUTABLE');
  }

  // Vérification de l'auto-lockout (empêcher de retirer le dernier ADMIN)
  if (body.roles !== undefined && !body.roles.includes('ADMIN') && user.roles.includes('ADMIN')) {
    const [adminRow] = await tx.select({ value: count() }).from(users).where(and(eq(users.organizationId, orgId), sql`${users.roles} @> ARRAY['ADMIN']::text[]`, eq(users.status, 'actif'), isNull(users.archivedAt)));
    const adminCount = Number(adminRow?.value ?? 0);
    if (adminCount <= 1) {
      throw new ApiError(403, 'Impossible de retirer le rôle ADMIN. Vous êtes le dernier administrateur actif.', 'LAST_ADMIN');
    }
  }

  // Empêcher la désactivation du dernier ADMIN
  if (body.status === 'inactif' && user.status === 'actif' && user.roles.includes('ADMIN')) {
    const [adminRow] = await tx.select({ value: count() }).from(users).where(and(eq(users.organizationId, orgId), sql`${users.roles} @> ARRAY['ADMIN']::text[]`, eq(users.status, 'actif'), isNull(users.archivedAt)));
    const adminCount = Number(adminRow?.value ?? 0);
    if (adminCount <= 1) {
      throw new ApiError(403, 'Impossible de désactiver le dernier administrateur actif.', 'LAST_ADMIN');
    }
  }

  if (body.roles !== undefined) await assertOrgRoles(tx, orgId, body.roles);
  if (body.centerIds !== undefined) {
    await assertOrgCenters(tx, orgId, body.centerIds);
    scope.assertAssignableCenters(body.centerIds);
  }

  const { centerIds, email, ...rest } = body;
  const normalizedEmail = email !== undefined ? email.trim().toLowerCase() : undefined;
  const emailChanged = normalizedEmail !== undefined && normalizedEmail !== user.email.toLowerCase();
  const [updated] = await tx.update(users).set({
    ...rest,
    ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
    ...(emailChanged ? { emailVerifiedAt: null } : {}),
  }).where(eq(users.id, user.id)).returning({
    id: users.id, matricule: users.matricule, firstName: users.firstName, lastName: users.lastName,
    email: users.email, roles: users.roles, status: users.status, avatarUrl: users.avatarUrl, emailVerifiedAt: users.emailVerifiedAt,
  });
  if (centerIds !== undefined) {
    await tx.delete(centerUsers).where(eq(centerUsers.userId, user.id));
    await Promise.all(centerIds.map((centerId) => tx.insert(centerUsers).values({ centerId, userId: user.id })));
  }
  return NextResponse.json(updated);
}, { permission: { resource: 'users', action: 'write' } });

export const DELETE = withApiRoute<Params>(async (req, { tx, orgId, userId, roles, scope, perms, params }) => {
  assertNotSelf(params.id, userId, 'archiver');
  const [row] = await tx.select().from(users).where(and(eq(users.id, params.id), eq(users.organizationId, orgId), isNull(users.archivedAt))).limit(1);
  const user = await findOrgScopedOrThrow(async () => row);
  if (scope.centerIds !== null) {
    const targetLinks = await tx.select({ centerId: centerUsers.centerId }).from(centerUsers).where(eq(centerUsers.userId, user.id));
    if (!targetLinks.some((link) => scope.centerIds!.includes(link.centerId))) throw new ApiError(404, "Utilisateur introuvable.", "NOT_FOUND");
  }
  await assertCanAssignRoles(tx, orgId, perms, user.roles);

  // Empêcher l'archivage du dernier ADMIN
  if (user.roles.includes('ADMIN') && user.status === 'actif') {
    const [adminRow] = await tx.select({ value: count() }).from(users).where(and(eq(users.organizationId, orgId), sql`${users.roles} @> ARRAY['ADMIN']::text[]`, eq(users.status, 'actif'), isNull(users.archivedAt)));
    const adminCount = Number(adminRow?.value ?? 0);
    if (adminCount <= 1) {
      throw new ApiError(403, "Impossible d'archiver le dernier administrateur actif.", 'LAST_ADMIN');
    }
  }

  if (!isAdminRoles(roles)) {
    const reason = await extractReasonFromRequest(req);
    const request = await createApprovalRequest(tx, {
      orgId,
      actorId: userId,
      actionType: 'ARCHIVE_USER',
      resourceType: 'user',
      resourceId: user.id,
      resourceLabel: `${user.firstName} ${user.lastName} (${user.email})`,
      snapshot: { email: user.email, roles: user.roles },
      reason,
    });
    return NextResponse.json({
      pendingApproval: true,
      approvalRequestId: request.id,
      message: "Demande d'archivage du compte envoyée à l'administrateur pour validation.",
    }, { status: 202 });
  }

  await tx.update(users).set({ archivedAt: new Date(), archivedById: userId, status: 'inactif' }).where(eq(users.id, user.id));
  return NextResponse.json({ success: true, archived: true });
}, { permission: { resource: 'users', action: 'write' } });

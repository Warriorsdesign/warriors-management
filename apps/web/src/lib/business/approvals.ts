import { randomUUID } from 'node:crypto';
import { and, count, eq, isNull, sql } from 'drizzle-orm';
import type { TenantClient } from '@/lib/db-types';
import {
  adminNotifications,
  approvalRequests,
  classGroups,
  expenses,
  formations,
  payments,
  students,
  users,
} from '@/lib/db/schema';
import { ApiError } from '@/lib/api/errors';
import { logAuditEvent } from '@/lib/audit/audit-logger';
import { assertPaymentFits, rebuildScheduleForStudent } from '@/lib/business/paymentSchedule';
import { assertClassHasRoom, isActiveStatus } from '@/lib/business/classStatus';
import { assertStudentQuota } from '@/lib/business/studentQuota';

export type ApprovalActionType =
  | 'ARCHIVE_STUDENT'
  | 'ARCHIVE_PAYMENT'
  | 'ARCHIVE_EXPENSE'
  | 'ARCHIVE_CLASS'
  | 'ARCHIVE_FORMATION'
  | 'ARCHIVE_USER'
  | 'UPDATE_PAYMENT'
  | 'UPDATE_EXPENSE'
  | 'CHANGE_STUDENT_STATUS'
  | 'UPDATE_FORMATION_COST';

export type ArchivableResourceType =
  | 'student'
  | 'payment'
  | 'expense'
  | 'class'
  | 'formation'
  | 'user';

export const ACTION_LABELS: Record<ApprovalActionType, string> = {
  ARCHIVE_STUDENT: 'Archivage étudiant',
  ARCHIVE_PAYMENT: 'Archivage paiement',
  ARCHIVE_EXPENSE: 'Archivage dépense',
  ARCHIVE_CLASS: 'Archivage classe',
  ARCHIVE_FORMATION: 'Archivage formation',
  ARCHIVE_USER: 'Archivage utilisateur',
  UPDATE_PAYMENT: 'Modification paiement',
  UPDATE_EXPENSE: 'Modification dépense',
  CHANGE_STUDENT_STATUS: 'Changement de statut étudiant',
  UPDATE_FORMATION_COST: 'Modification coût formation',
};

export const RESOURCE_LABELS: Record<ArchivableResourceType, string> = {
  student: 'Étudiant',
  payment: 'Paiement',
  expense: 'Dépense',
  class: 'Classe',
  formation: 'Formation',
  user: 'Utilisateur',
};

export function isAdminRoles(roles: string[]): boolean {
  return roles.includes('ADMIN');
}

export async function extractReasonFromRequest(
  req: Request,
  parsedBody?: { reason?: string; motif?: string }
): Promise<string> {
  const fromParsed = parsedBody?.reason?.trim();
  if (fromParsed) return fromParsed;

  try {
    const url = new URL(req.url);
    const fromQuery = url.searchParams.get('reason')?.trim();
    if (fromQuery) return fromQuery;
  } catch {
    // ignore
  }

  try {
    const text = await req.clone().text();
    if (text) {
      const json = JSON.parse(text) as { reason?: unknown };
      if (typeof json.reason === 'string' && json.reason.trim()) {
        return json.reason.trim();
      }
    }
  } catch {
    // body absent ou non-JSON
  }

  return '';
}

export async function notifyAdmins(
  tx: TenantClient,
  orgId: string,
  input: {
    actorId?: string | null;
    kind: 'approval_needed' | 'info_alert';
    title: string;
    message: string;
    href?: string | null;
    approvalRequestId?: string | null;
  }
): Promise<void> {
  const admins = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.organizationId, orgId),
        eq(users.status, 'actif'),
        isNull(users.archivedAt),
        sql`${users.roles} @> ARRAY['ADMIN']::text[]`
      )
    );

  const recipients = admins.filter((a) => a.id !== input.actorId);
  if (recipients.length === 0) return;

  await Promise.all(
    recipients.map((admin) =>
      tx.insert(adminNotifications).values({
        organizationId: orgId,
        recipientId: admin.id,
        actorId: input.actorId ?? null,
        kind: input.kind,
        title: input.title,
        message: input.message,
        href: input.href ?? null,
        approvalRequestId: input.approvalRequestId ?? null,
      })
    )
  );
}

export async function notifyUser(
  tx: TenantClient,
  orgId: string,
  recipientId: string,
  input: {
    actorId?: string | null;
    kind: 'approval_approved' | 'approval_rejected' | 'info_alert';
    title: string;
    message: string;
    href?: string | null;
    approvalRequestId?: string | null;
  }
): Promise<void> {
  await tx.insert(adminNotifications).values({
    organizationId: orgId,
    recipientId,
    actorId: input.actorId ?? null,
    kind: input.kind,
    title: input.title,
    message: input.message,
    href: input.href ?? null,
    approvalRequestId: input.approvalRequestId ?? null,
  });
}

export async function createApprovalRequest(
  tx: TenantClient,
  input: {
    orgId: string;
    actorId: string;
    actionType: ApprovalActionType;
    resourceType: ArchivableResourceType;
    resourceId: string;
    resourceLabel: string;
    payload?: Record<string, unknown> | null;
    snapshot?: Record<string, unknown> | null;
    reason: string;
  }
) {
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 3) {
    throw new ApiError(
      400,
      'Veuillez indiquer un motif (au moins 3 caractères) pour soumettre cette demande à validation.',
      'REASON_REQUIRED'
    );
  }

  const [existing] = await tx
    .select({ id: approvalRequests.id })
    .from(approvalRequests)
    .where(
      and(
        eq(approvalRequests.organizationId, input.orgId),
        eq(approvalRequests.resourceType, input.resourceType),
        eq(approvalRequests.resourceId, input.resourceId),
        eq(approvalRequests.actionType, input.actionType),
        eq(approvalRequests.status, 'pending')
      )
    )
    .limit(1);

  if (existing) {
    throw new ApiError(
      409,
      'Une demande similaire est déjà en attente de validation par un administrateur.',
      'APPROVAL_ALREADY_PENDING'
    );
  }

  const [actor] = await tx
    .select({ firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(eq(users.id, input.actorId))
    .limit(1);
  const actorName = actor ? `${actor.firstName} ${actor.lastName}` : 'Un utilisateur';

  const [created] = await tx
    .insert(approvalRequests)
    .values({
      organizationId: input.orgId,
      actionType: input.actionType,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      resourceLabel: input.resourceLabel,
      payload: (input.payload ?? null) as object | null,
      snapshot: (input.snapshot ?? null) as object | null,
      reason: cleanReason,
      status: 'pending',
      requestedById: input.actorId,
    })
    .returning();

  await notifyAdmins(tx, input.orgId, {
    actorId: input.actorId,
    kind: 'approval_needed',
    title: ACTION_LABELS[input.actionType],
    message: `${actorName} demande : ${ACTION_LABELS[input.actionType].toLowerCase()} — « ${input.resourceLabel} ». Motif : ${cleanReason}`,
    href: '/validations',
    approvalRequestId: created.id,
  });

  return created;
}

type ProgressionLog = {
  id: string;
  date: string;
  status: string;
  level?: string | null;
  recordedBy: string;
  reason?: string;
};

export async function executeApprovalRequest(
  tx: TenantClient,
  input: {
    orgId: string;
    reviewerId: string;
    requestId: string;
    reviewNote?: string;
  }
) {
  const [reqRow] = await tx
    .select()
    .from(approvalRequests)
    .where(and(eq(approvalRequests.id, input.requestId), eq(approvalRequests.organizationId, input.orgId)))
    .limit(1);

  if (!reqRow) throw new ApiError(404, 'Demande introuvable.', 'NOT_FOUND');
  if (reqRow.status !== 'pending') {
    throw new ApiError(409, 'Cette demande a déjà été traitée.', 'APPROVAL_ALREADY_PROCESSED');
  }

  const now = new Date();
  const payload = (reqRow.payload ?? {}) as Record<string, unknown>;
  const actionType = reqRow.actionType as ApprovalActionType;

  switch (actionType) {
    case 'ARCHIVE_STUDENT': {
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, reqRow.resourceId), eq(students.organizationId, input.orgId)))
        .limit(1);
      if (!student) throw new ApiError(404, 'Étudiant introuvable.', 'NOT_FOUND');
      await tx
        .update(students)
        .set({ archivedAt: now, archivedById: reqRow.requestedById })
        .where(eq(students.id, student.id));
      break;
    }

    case 'ARCHIVE_PAYMENT': {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, reqRow.resourceId), eq(payments.organizationId, input.orgId)))
        .limit(1);
      if (!payment) throw new ApiError(404, 'Paiement introuvable.', 'NOT_FOUND');
      await tx
        .update(payments)
        .set({ archivedAt: now, archivedById: reqRow.requestedById })
        .where(eq(payments.id, payment.id));
      await rebuildScheduleForStudent(tx, payment.studentId, input.orgId);
      break;
    }

    case 'ARCHIVE_EXPENSE': {
      const [expense] = await tx
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, reqRow.resourceId), eq(expenses.organizationId, input.orgId)))
        .limit(1);
      if (!expense) throw new ApiError(404, 'Dépense introuvable.', 'NOT_FOUND');
      await tx
        .update(expenses)
        .set({ archivedAt: now, archivedById: reqRow.requestedById })
        .where(eq(expenses.id, expense.id));
      break;
    }

    case 'ARCHIVE_CLASS': {
      const [cls] = await tx
        .select()
        .from(classGroups)
        .where(and(eq(classGroups.id, reqRow.resourceId), eq(classGroups.organizationId, input.orgId)))
        .limit(1);
      if (!cls) throw new ApiError(404, 'Classe introuvable.', 'NOT_FOUND');
      const [cnt] = await tx
        .select({ value: count() })
        .from(students)
        .where(and(eq(students.classId, cls.id), isNull(students.archivedAt)));
      if (Number(cnt?.value ?? 0) > 0) {
        throw new ApiError(
          409,
          "Impossible d'archiver : cette classe contient encore des étudiants actifs.",
          'CLASS_HAS_STUDENTS'
        );
      }
      await tx
        .update(classGroups)
        .set({ archivedAt: now, archivedById: reqRow.requestedById })
        .where(eq(classGroups.id, cls.id));
      break;
    }

    case 'ARCHIVE_FORMATION': {
      const [formation] = await tx
        .select()
        .from(formations)
        .where(and(eq(formations.id, reqRow.resourceId), eq(formations.organizationId, input.orgId)))
        .limit(1);
      if (!formation) throw new ApiError(404, 'Formation introuvable.', 'NOT_FOUND');
      const [cnt] = await tx
        .select({ value: count() })
        .from(classGroups)
        .where(and(eq(classGroups.formationId, formation.id), isNull(classGroups.archivedAt)));
      if (Number(cnt?.value ?? 0) > 0) {
        throw new ApiError(
          409,
          "Impossible d'archiver : des classes non archivées utilisent encore cette formation.",
          'FORMATION_HAS_CLASSES'
        );
      }
      await tx
        .update(formations)
        .set({ archivedAt: now, archivedById: reqRow.requestedById })
        .where(eq(formations.id, formation.id));
      break;
    }

    case 'ARCHIVE_USER': {
      const [targetUser] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, reqRow.resourceId), eq(users.organizationId, input.orgId)))
        .limit(1);
      if (!targetUser) throw new ApiError(404, 'Utilisateur introuvable.', 'NOT_FOUND');
      if (targetUser.roles.includes('ADMIN') && targetUser.status === 'actif' && !targetUser.archivedAt) {
        const [adminRow] = await tx
          .select({ value: count() })
          .from(users)
          .where(
            and(
              eq(users.organizationId, input.orgId),
              sql`${users.roles} @> ARRAY['ADMIN']::text[]`,
              eq(users.status, 'actif'),
              isNull(users.archivedAt)
            )
          );
        if (Number(adminRow?.value ?? 0) <= 1) {
          throw new ApiError(403, "Impossible d'archiver le dernier administrateur actif.", 'LAST_ADMIN');
        }
      }
      await tx
        .update(users)
        .set({ archivedAt: now, archivedById: reqRow.requestedById, status: 'inactif' })
        .where(eq(users.id, targetUser.id));
      break;
    }

    case 'UPDATE_PAYMENT': {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, reqRow.resourceId), eq(payments.organizationId, input.orgId)))
        .limit(1);
      if (!payment) throw new ApiError(404, 'Paiement introuvable.', 'NOT_FOUND');
      const newAmount = typeof payload.amount === 'number' ? payload.amount : undefined;
      if (newAmount !== undefined) {
        await assertPaymentFits(tx, payment.studentId, input.orgId, newAmount, payment.id);
      }
      await tx
        .update(payments)
        .set({
          ...(newAmount !== undefined ? { amount: newAmount } : {}),
          ...(typeof payload.method === 'string' ? { method: payload.method } : {}),
          ...(typeof payload.motif === 'string' ? { motif: payload.motif } : {}),
          ...(typeof payload.reference === 'string' ? { reference: payload.reference } : {}),
          ...(typeof payload.date === 'string' ? { date: new Date(payload.date) } : {}),
        })
        .where(eq(payments.id, payment.id));
      await rebuildScheduleForStudent(tx, payment.studentId, input.orgId);
      break;
    }

    case 'UPDATE_EXPENSE': {
      const [expense] = await tx
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, reqRow.resourceId), eq(expenses.organizationId, input.orgId)))
        .limit(1);
      if (!expense) throw new ApiError(404, 'Dépense introuvable.', 'NOT_FOUND');
      await tx
        .update(expenses)
        .set({
          ...(typeof payload.title === 'string' ? { title: payload.title } : {}),
          ...(typeof payload.amount === 'number' ? { amount: payload.amount } : {}),
          ...(typeof payload.category === 'string' ? { category: payload.category } : {}),
          ...(typeof payload.description === 'string' ? { description: payload.description } : {}),
          ...(typeof payload.centerId === 'string' ? { centerId: payload.centerId } : {}),
          ...(typeof payload.date === 'string' ? { date: new Date(payload.date) } : {}),
        })
        .where(eq(expenses.id, expense.id));
      break;
    }

    case 'CHANGE_STUDENT_STATUS': {
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, reqRow.resourceId), eq(students.organizationId, input.orgId)))
        .limit(1);
      if (!student) throw new ApiError(404, 'Étudiant introuvable.', 'NOT_FOUND');
      const nextStatus = typeof payload.status === 'string' ? payload.status : null;
      if (!nextStatus) throw new ApiError(400, 'Statut cible manquant.', 'INVALID_PAYLOAD');
      const existingLogs = (student.progressionLogs as ProgressionLog[] | null) ?? [];
      const newLog: ProgressionLog = {
        id: randomUUID(),
        date: now.toISOString(),
        status: nextStatus,
        level: student.currentLevel,
        recordedBy: reqRow.requestedById,
        reason: typeof payload.motif === 'string' && payload.motif ? payload.motif : reqRow.reason,
      };
      await tx
        .update(students)
        .set({ currentStatus: nextStatus, progressionLogs: [newLog, ...existingLogs] })
        .where(eq(students.id, student.id));
      await rebuildScheduleForStudent(tx, student.id, input.orgId).catch(() => undefined);
      break;
    }

    case 'UPDATE_FORMATION_COST': {
      const [formation] = await tx
        .select()
        .from(formations)
        .where(and(eq(formations.id, reqRow.resourceId), eq(formations.organizationId, input.orgId)))
        .limit(1);
      if (!formation) throw new ApiError(404, 'Formation introuvable.', 'NOT_FOUND');
      if (typeof payload.totalCost !== 'number') {
        throw new ApiError(400, 'Coût cible manquant.', 'INVALID_PAYLOAD');
      }
      await tx
        .update(formations)
        .set({ totalCost: payload.totalCost })
        .where(eq(formations.id, formation.id));
      break;
    }
  }

  const [updated] = await tx
    .update(approvalRequests)
    .set({
      status: 'approved',
      reviewedById: input.reviewerId,
      reviewedAt: now,
      reviewNote: input.reviewNote?.trim() || null,
    })
    .where(eq(approvalRequests.id, reqRow.id))
    .returning();

  const [reviewer] = await tx
    .select({ email: users.email, firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(eq(users.id, input.reviewerId))
    .limit(1);
  const reviewerName = reviewer ? `${reviewer.firstName} ${reviewer.lastName}` : 'Administrateur';

  await notifyUser(tx, input.orgId, reqRow.requestedById, {
    actorId: input.reviewerId,
    kind: 'approval_approved',
    title: 'Demande approuvée',
    message: `${reviewerName} a approuvé : ${ACTION_LABELS[actionType]} — « ${reqRow.resourceLabel} ».${input.reviewNote?.trim() ? ` Note : ${input.reviewNote.trim()}` : ''}`,
    href: '/validations',
    approvalRequestId: reqRow.id,
  });

  await logAuditEvent({
    actorId: input.reviewerId,
    actorEmail: reviewer?.email ?? 'unknown',
    actorName: reviewerName,
    action: 'APPROVAL_APPROVED',
    resource: 'ApprovalRequest',
    resourceId: reqRow.id,
    details: { actionType, resourceType: reqRow.resourceType, resourceId: reqRow.resourceId, resourceLabel: reqRow.resourceLabel },
  }).catch(() => undefined);

  return updated;
}

export async function rejectApprovalRequest(
  tx: TenantClient,
  input: {
    orgId: string;
    reviewerId: string;
    requestId: string;
    reviewNote?: string;
  }
) {
  const [reqRow] = await tx
    .select()
    .from(approvalRequests)
    .where(and(eq(approvalRequests.id, input.requestId), eq(approvalRequests.organizationId, input.orgId)))
    .limit(1);

  if (!reqRow) throw new ApiError(404, 'Demande introuvable.', 'NOT_FOUND');
  if (reqRow.status !== 'pending') {
    throw new ApiError(409, 'Cette demande a déjà été traitée.', 'APPROVAL_ALREADY_PROCESSED');
  }

  const now = new Date();
  const [updated] = await tx
    .update(approvalRequests)
    .set({
      status: 'rejected',
      reviewedById: input.reviewerId,
      reviewedAt: now,
      reviewNote: input.reviewNote?.trim() || null,
    })
    .where(eq(approvalRequests.id, reqRow.id))
    .returning();

  const [reviewer] = await tx
    .select({ email: users.email, firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(eq(users.id, input.reviewerId))
    .limit(1);
  const reviewerName = reviewer ? `${reviewer.firstName} ${reviewer.lastName}` : 'Administrateur';
  const actionType = reqRow.actionType as ApprovalActionType;

  await notifyUser(tx, input.orgId, reqRow.requestedById, {
    actorId: input.reviewerId,
    kind: 'approval_rejected',
    title: 'Demande refusée',
    message: `${reviewerName} a refusé : ${ACTION_LABELS[actionType]} — « ${reqRow.resourceLabel} ».${input.reviewNote?.trim() ? ` Motif : ${input.reviewNote.trim()}` : ''}`,
    href: '/validations',
    approvalRequestId: reqRow.id,
  });

  await logAuditEvent({
    actorId: input.reviewerId,
    actorEmail: reviewer?.email ?? 'unknown',
    actorName: reviewerName,
    action: 'APPROVAL_REJECTED',
    resource: 'ApprovalRequest',
    resourceId: reqRow.id,
    details: { actionType, resourceType: reqRow.resourceType, resourceId: reqRow.resourceId, reviewNote: input.reviewNote ?? null },
  }).catch(() => undefined);

  return updated;
}

export async function restoreArchivedResource(
  tx: TenantClient,
  input: {
    orgId: string;
    actorId: string;
    resourceType: ArchivableResourceType;
    resourceId: string;
  }
) {
  switch (input.resourceType) {
    case 'student': {
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, input.resourceId), eq(students.organizationId, input.orgId)))
        .limit(1);
      if (!student || !student.archivedAt) throw new ApiError(404, 'Étudiant archivé introuvable.', 'NOT_FOUND');
      const [cls] = await tx
        .select()
        .from(classGroups)
        .where(and(eq(classGroups.id, student.classId), eq(classGroups.organizationId, input.orgId)))
        .limit(1);
      if (!cls || cls.archivedAt) {
        throw new ApiError(
          409,
          "Restaurez d'abord la classe de cet étudiant avant de le restaurer.",
          'CLASS_ARCHIVED'
        );
      }
      if (isActiveStatus(student.currentStatus)) {
        await assertClassHasRoom(tx, cls, student.id);
        await assertStudentQuota(tx, input.orgId);
      }
      await tx
        .update(students)
        .set({ archivedAt: null, archivedById: null })
        .where(eq(students.id, student.id));
      return { id: student.id, resourceType: input.resourceType };
    }

    case 'payment': {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, input.resourceId), eq(payments.organizationId, input.orgId)))
        .limit(1);
      if (!payment || !payment.archivedAt) throw new ApiError(404, 'Paiement archivé introuvable.', 'NOT_FOUND');
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, payment.studentId), eq(students.organizationId, input.orgId)))
        .limit(1);
      if (!student || student.archivedAt) {
        throw new ApiError(
          409,
          "Restaurez d'abord l'étudiant avant de restaurer ce paiement.",
          'STUDENT_ARCHIVED'
        );
      }
      await assertPaymentFits(tx, payment.studentId, input.orgId, payment.amount, payment.id);
      await tx
        .update(payments)
        .set({ archivedAt: null, archivedById: null })
        .where(eq(payments.id, payment.id));
      await rebuildScheduleForStudent(tx, payment.studentId, input.orgId);
      return { id: payment.id, resourceType: input.resourceType };
    }

    case 'expense': {
      const [expense] = await tx
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, input.resourceId), eq(expenses.organizationId, input.orgId)))
        .limit(1);
      if (!expense || !expense.archivedAt) throw new ApiError(404, 'Dépense archivée introuvable.', 'NOT_FOUND');
      await tx
        .update(expenses)
        .set({ archivedAt: null, archivedById: null })
        .where(eq(expenses.id, expense.id));
      return { id: expense.id, resourceType: input.resourceType };
    }

    case 'class': {
      const [cls] = await tx
        .select()
        .from(classGroups)
        .where(and(eq(classGroups.id, input.resourceId), eq(classGroups.organizationId, input.orgId)))
        .limit(1);
      if (!cls || !cls.archivedAt) throw new ApiError(404, 'Classe archivée introuvable.', 'NOT_FOUND');
      const [formation] = await tx
        .select()
        .from(formations)
        .where(and(eq(formations.id, cls.formationId), eq(formations.organizationId, input.orgId)))
        .limit(1);
      if (!formation || formation.archivedAt) {
        throw new ApiError(
          409,
          "Restaurez d'abord la formation de cette classe avant de la restaurer.",
          'FORMATION_ARCHIVED'
        );
      }
      await tx
        .update(classGroups)
        .set({ archivedAt: null, archivedById: null })
        .where(eq(classGroups.id, cls.id));
      return { id: cls.id, resourceType: input.resourceType };
    }

    case 'formation': {
      const [formation] = await tx
        .select()
        .from(formations)
        .where(and(eq(formations.id, input.resourceId), eq(formations.organizationId, input.orgId)))
        .limit(1);
      if (!formation || !formation.archivedAt) throw new ApiError(404, 'Formation archivée introuvable.', 'NOT_FOUND');
      await tx
        .update(formations)
        .set({ archivedAt: null, archivedById: null })
        .where(eq(formations.id, formation.id));
      return { id: formation.id, resourceType: input.resourceType };
    }

    case 'user': {
      const [user] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, input.resourceId), eq(users.organizationId, input.orgId)))
        .limit(1);
      if (!user || !user.archivedAt) throw new ApiError(404, 'Utilisateur archivé introuvable.', 'NOT_FOUND');
      await tx
        .update(users)
        .set({ archivedAt: null, archivedById: null, status: 'actif' })
        .where(eq(users.id, user.id));
      return { id: user.id, resourceType: input.resourceType };
    }
  }
}

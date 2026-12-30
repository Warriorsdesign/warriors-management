export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { withLiveStatus } from '@/lib/business/paymentSchedule';
import { assertClassHasRoom } from '@/lib/business/classStatus';
import { assertStudentQuota } from '@/lib/business/studentQuota';
import { createStudentSchema } from '@/lib/validation/students';
import { generateStudentMatricule } from '@/lib/business/matricule';
import { generateReceiptNumber } from '@/lib/business/receiptNumber';
import { buildInitialSchedule, rebuildScheduleForStudent } from '@/lib/business/paymentSchedule';
import { ApiError } from '@/lib/api/errors';
import { parseCenterIds } from '@/lib/api/centerFilter';
import { redactScheduleSummary } from '@/lib/business/studentFinance';
import { students, classGroups, formations, centers, paymentSchedules, payments } from '@/lib/db/schema';
import { and, asc, eq, gt, ilike, or, inArray, isNull, desc, count, sql } from 'drizzle-orm';
import type { StudentSortOption, StudentStatusCounts } from '@/lib/api/types';

const EN_COURS_STATUSES = ['en_cours', 'nouvel_inscrit', 'reinscrit', 'niveau_terminee'];

function emptyStatusCounts(): StudentStatusCounts {
  return {
    all: 0,
    en_cours: 0,
    formation_terminee: 0,
    suspendu: 0,
    abandonne: 0,
  };
}

export const GET = withApiRoute(async (_req, { tx, orgId, scope, perms, searchParams }) => {
  const search = searchParams.get('search')?.trim();
  const formationIds = searchParams.getAll('formationId');
  const classIds = searchParams.getAll('classId');
  const statuses = searchParams.getAll('status');
  const centerIds = scope.effective(parseCenterIds(searchParams));
  const rawPaymentStatus = searchParams.get('paymentStatus')?.trim() ?? '';
  const rawSort = (searchParams.get('sort')?.trim() ?? 'newest') as StudentSortOption;
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') ?? '10', 10) || 10));

  const level = perms.studentFinance;
  const validPaymentStatus =
    level !== 'none' &&
      (rawPaymentStatus === 'a_jour' ||
        rawPaymentStatus === 'en_retard' ||
        rawPaymentStatus === 'solde' ||
        rawPaymentStatus === 'suspendu' ||
        rawPaymentStatus === 'abandonne')
      ? rawPaymentStatus
      : '';
  const sort: StudentSortOption =
    rawSort === 'remaining_desc' && level !== 'full'
      ? 'newest'
      : rawSort === 'name_asc' || rawSort === 'name_desc' || rawSort === 'remaining_desc'
        ? rawSort
        : 'newest';

  const baseFilters = [eq(students.organizationId, orgId), isNull(students.archivedAt)];
  if (search) {
    baseFilters.push(
      or(
        ilike(students.firstName, `%${search}%`),
        ilike(students.lastName, `%${search}%`),
        ilike(students.matricule, `%${search}%`),
      )!,
    );
  }
  if (formationIds.length) baseFilters.push(inArray(classGroups.formationId, formationIds));
  if (classIds.length) baseFilters.push(inArray(students.classId, classIds));
  if (centerIds.length) baseFilters.push(inArray(classGroups.centerId, centerIds));

  // Compteurs par statut sur les filtres de base (hors filtre status / paymentStatus)
  const statusRows = await tx
    .select({ status: students.currentStatus, value: count() })
    .from(students)
    .innerJoin(classGroups, eq(classGroups.id, students.classId))
    .where(and(...baseFilters))
    .groupBy(students.currentStatus);

  const statusCounts = emptyStatusCounts();
  for (const row of statusRows) {
    const val = Number(row.value ?? 0);
    statusCounts.all += val;
    if (row.status === 'formation_terminee' || row.status === 'suspendu' || row.status === 'abandonne') {
      statusCounts[row.status] += val;
    } else {
      statusCounts.en_cours += val;
    }
  }

  // Nombre exact d'étudiants en retard (statut recalculé en temps réel) si le rôle voit le statut financier
  let lateCount: number | undefined;
  if (level !== 'none') {
    const activeScheduleRows = await tx
      .select({
        status: paymentSchedules.status,
        remainingAmount: paymentSchedules.remainingAmount,
        installments: paymentSchedules.installments,
        studentStatus: students.currentStatus,
      })
      .from(students)
      .innerJoin(classGroups, eq(classGroups.id, students.classId))
      .innerJoin(paymentSchedules, eq(paymentSchedules.studentId, students.id))
      .where(and(...baseFilters, gt(paymentSchedules.remainingAmount, 0)));
    lateCount = activeScheduleRows.reduce(
      (acc, row) => acc + (withLiveStatus(row, undefined, row.studentStatus).status === 'en_retard' ? 1 : 0),
      0,
    );
  }

  const filters = [...baseFilters];
  if (statuses.length) {
    const expandedStatuses = statuses.includes('en_cours')
      ? Array.from(new Set([...statuses, ...EN_COURS_STATUSES]))
      : statuses;
    filters.push(inArray(students.currentStatus, expandedStatuses));
  }
  const where = and(...filters);

  const orderBy =
    sort === 'name_asc'
      ? [asc(students.lastName), asc(students.firstName)]
      : sort === 'name_desc'
        ? [desc(students.lastName), desc(students.firstName)]
        : sort === 'remaining_desc'
          ? [desc(sql`COALESCE(${paymentSchedules.remainingAmount}, 0)`), desc(students.createdAt)]
          : [desc(students.createdAt)];

  const baseSelect = tx
    .select({
      student: students,
      formationName: formations.name,
      className: classGroups.name,
      centerName: centers.name,
      scheduleStatus: paymentSchedules.status,
      scheduleRemainingAmount: paymentSchedules.remainingAmount,
      scheduleTotalAmount: paymentSchedules.totalAmount,
      schedulePaidAmount: paymentSchedules.paidAmount,
      scheduleInstallments: paymentSchedules.installments,
    })
    .from(students)
    .innerJoin(classGroups, eq(classGroups.id, students.classId))
    .innerJoin(formations, eq(formations.id, classGroups.formationId))
    .innerJoin(centers, eq(centers.id, classGroups.centerId))
    .leftJoin(paymentSchedules, eq(paymentSchedules.studentId, students.id))
    .where(where)
    .orderBy(...orderBy);

  const mapRow = (row: Awaited<typeof baseSelect>[number]) => {
    const live =
      row.scheduleStatus !== null && row.scheduleRemainingAmount !== null
        ? withLiveStatus(
          {
            status: row.scheduleStatus,
            remainingAmount: row.scheduleRemainingAmount,
            totalAmount: row.scheduleTotalAmount ?? undefined,
            paidAmount: row.schedulePaidAmount ?? undefined,
            installments: row.scheduleInstallments,
          },
          undefined,
          row.student.currentStatus,
        )
        : undefined;
    return {
      ...row.student,
      formationName: row.formationName,
      className: row.className,
      centerName: row.centerName,
      schedule: redactScheduleSummary(
        live
          ? {
            status: live.status,
            remainingAmount: live.remainingAmount,
            totalAmount: live.totalAmount,
            paidAmount: live.paidAmount,
          }
          : undefined,
        level,
      ),
      _liveStatus: live?.status,
    };
  };

  let total: number;
  let data;

  if (validPaymentStatus) {
    const allRows = await baseSelect;
    const filtered = allRows.map(mapRow).filter((r) => r._liveStatus === validPaymentStatus);
    total = filtered.length;
    data = filtered
      .slice((page - 1) * pageSize, page * pageSize)
      .map(({ _liveStatus: _ignored, ...rest }) => rest);
  } else {
    const [totalRow] = await tx
      .select({ value: count() })
      .from(students)
      .innerJoin(classGroups, eq(classGroups.id, students.classId))
      .where(where);
    total = Number(totalRow?.value ?? 0);
    const pagedRows = await baseSelect.limit(pageSize).offset((page - 1) * pageSize);
    data = pagedRows.map((row) => {
      const { _liveStatus: _ignored, ...rest } = mapRow(row);
      return rest;
    });
  }

  return NextResponse.json({
    data,
    meta: {
      total,
      page,
      pageSize,
      statusCounts,
      ...(level !== 'none' ? { lateCount } : {}),
    },
  });
}, { permission: { resource: 'students', action: 'read' } });

export const POST = withApiRoute(async (req, { tx, orgId, userId, scope, perms }) => {
  const body = createStudentSchema.parse(await req.json());
  const [classRow] = await tx.select({ classGroup: classGroups, formation: formations }).from(classGroups).innerJoin(formations, eq(formations.id, classGroups.formationId)).where(and(eq(classGroups.id, body.classId), eq(classGroups.organizationId, orgId))).limit(1);
  if (!classRow) throw new ApiError(400, 'Classe introuvable.', 'CLASS_NOT_FOUND');
  const classGroup = { ...classRow.classGroup, formation: classRow.formation };
  scope.assertCenter(classGroup.centerId);
  if (body.registrationFee > classGroup.formation.totalCost) throw new ApiError(400, `Les frais d'inscription dépassent le coût de la formation (${classGroup.formation.totalCost} FCFA).`, 'FEE_EXCEEDS_COST');
  const initialStatus = 'en_cours';
  await assertClassHasRoom(tx, classGroup);
  await assertStudentQuota(tx, orgId);
  const matricule = await generateStudentMatricule(tx, orgId);
  const initial = buildInitialSchedule(
    { totalCost: classGroup.formation.totalCost, registrationFee: body.registrationFee, installmentsCount: body.installmentsCount, installmentInterval: body.installmentInterval, enrollmentDate: body.enrollmentDate },
    undefined,
    initialStatus,
  );
  const [student] = await tx.insert(students).values({ matricule, firstName: body.firstName, lastName: body.lastName, contact: body.contact, email: body.email || undefined, gender: body.gender, currentStatus: initialStatus, currentLevel: body.currentLevel, classId: body.classId, enrollmentDate: new Date(body.enrollmentDate), organizationId: orgId }).returning();
  const [schedule] = await tx.insert(paymentSchedules).values({ studentId: student.id, organizationId: orgId, totalAmount: initial.totalAmount, paidAmount: initial.paidAmount, remainingAmount: initial.remainingAmount, status: initial.status, registrationFee: body.registrationFee, installmentsCount: body.installmentsCount, installmentInterval: body.installmentInterval, installments: initial.installments as object }).returning();
  let payment = null;
  if (body.registrationFee > 0) {
    const paymentDate = new Date(body.enrollmentDate);
    const receiptNumber = await generateReceiptNumber(tx, orgId, paymentDate);
    [payment] = await tx.insert(payments).values({ studentId: student.id, organizationId: orgId, amount: body.registrationFee, date: paymentDate, method: body.paymentMethod, motif: "Frais d'inscription", receiptNumber, recordedById: userId }).returning();
  }
  const finalSchedule = payment ? await rebuildScheduleForStudent(tx, student.id, orgId) : schedule;
  const full = perms.studentFinance === 'full';
  return NextResponse.json({ student, schedule: full ? finalSchedule : null, payment: full ? payment : null }, { status: 201 });
}, { permission: { resource: 'students', action: 'write' } });

export const dynamic = 'force-dynamic';

import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { withApiRoute } from '@/lib/api/handler';
import { parseCenterIds } from '@/lib/api/centerFilter';
import { withLiveStatus } from '@/lib/business/paymentSchedule';
import { xlsxResponseHeaders } from '@/lib/import/http';
import { centers, classGroups, formations, paymentSchedules, students } from '@/lib/db/schema';
import type { StudentSortOption } from '@/lib/api/types';

const MAX_EXPORT_ROWS = 5000;

const EN_COURS_STATUSES = ['en_cours', 'nouvel_inscrit', 'reinscrit', 'niveau_terminee'];

const STUDENT_STATUS_LABELS: Record<string, string> = {
  en_cours: 'En cours',
  nouvel_inscrit: 'En cours',
  reinscrit: 'En cours',
  niveau_terminee: 'En cours',
  formation_terminee: 'Terminé',
  suspendu: 'Suspendu',
  abandonne: 'Abandonné',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  a_jour: 'À jour',
  en_retard: 'En retard',
  solde: 'Soldé',
  suspendu: 'Suspendu',
  abandonne: 'Abandonné',
};

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
const HEADER_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };

export const GET = withApiRoute(async (_req, { tx, orgId, scope, perms, searchParams }) => {
  const search = searchParams.get('search')?.trim();
  const formationIds = searchParams.getAll('formationId');
  const classIds = searchParams.getAll('classId');
  const statuses = searchParams.getAll('status');
  const centerIds = scope.effective(parseCenterIds(searchParams));
  const rawPaymentStatus = searchParams.get('paymentStatus')?.trim() ?? '';
  const rawSort = (searchParams.get('sort')?.trim() ?? 'newest') as StudentSortOption;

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

  const filters = [eq(students.organizationId, orgId), isNull(students.archivedAt)];
  if (search) {
    filters.push(
      or(
        ilike(students.firstName, `%${search}%`),
        ilike(students.lastName, `%${search}%`),
        ilike(students.matricule, `%${search}%`),
      )!,
    );
  }
  if (statuses.length) {
    const expandedStatuses = statuses.includes('en_cours')
      ? Array.from(new Set([...statuses, ...EN_COURS_STATUSES]))
      : statuses;
    filters.push(inArray(students.currentStatus, expandedStatuses));
  }
  if (formationIds.length) filters.push(inArray(classGroups.formationId, formationIds));
  if (classIds.length) filters.push(inArray(students.classId, classIds));
  if (centerIds.length) filters.push(inArray(classGroups.centerId, centerIds));

  const orderBy =
    sort === 'name_asc'
      ? [asc(students.lastName), asc(students.firstName)]
      : sort === 'name_desc'
        ? [desc(students.lastName), desc(students.firstName)]
        : sort === 'remaining_desc'
          ? [desc(sql`COALESCE(${paymentSchedules.remainingAmount}, 0)`), desc(students.createdAt)]
          : [desc(students.createdAt)];

  const rawRows = await tx
    .select({
      matricule: students.matricule,
      firstName: students.firstName,
      lastName: students.lastName,
      gender: students.gender,
      contact: students.contact,
      email: students.email,
      currentStatus: students.currentStatus,
      enrollmentDate: students.enrollmentDate,
      centerName: centers.name,
      formationName: formations.name,
      className: classGroups.name,
      scheduleStatus: paymentSchedules.status,
      scheduleTotalAmount: paymentSchedules.totalAmount,
      schedulePaidAmount: paymentSchedules.paidAmount,
      scheduleRemainingAmount: paymentSchedules.remainingAmount,
      scheduleInstallments: paymentSchedules.installments,
    })
    .from(students)
    .innerJoin(classGroups, eq(classGroups.id, students.classId))
    .innerJoin(formations, eq(formations.id, classGroups.formationId))
    .innerJoin(centers, eq(centers.id, classGroups.centerId))
    .leftJoin(paymentSchedules, eq(paymentSchedules.studentId, students.id))
    .where(and(...filters))
    .orderBy(...orderBy)
    .limit(MAX_EXPORT_ROWS);

  const rows = rawRows
    .map((row) => {
      const live =
        row.scheduleStatus !== null && row.scheduleRemainingAmount !== null
          ? withLiveStatus(
              {
                status: row.scheduleStatus,
                remainingAmount: row.scheduleRemainingAmount,
                installments: row.scheduleInstallments,
              },
              undefined,
              row.currentStatus,
            )
          : undefined;
      return { ...row, liveStatus: live?.status ?? null };
    })
    .filter((row) => (validPaymentStatus ? row.liveStatus === validPaymentStatus : true));

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Warriors Management';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Étudiants');

  const columns: Partial<ExcelJS.Column>[] = [
    { header: 'Matricule', key: 'matricule', width: 16 },
    { header: 'Prénom', key: 'firstName', width: 18 },
    { header: 'Nom', key: 'lastName', width: 18 },
    { header: 'Sexe', key: 'gender', width: 12 },
    { header: 'Téléphone', key: 'contact', width: 18 },
    { header: 'Email', key: 'email', width: 26 },
    { header: 'Centre', key: 'centerName', width: 20 },
    { header: 'Formation', key: 'formationName', width: 26 },
    { header: 'Classe', key: 'className', width: 20 },
    { header: 'Statut', key: 'currentStatus', width: 20 },
    { header: "Date d'inscription", key: 'enrollmentDate', width: 18 },
  ];

  if (level !== 'none') {
    columns.push({ header: 'Statut paiement', key: 'paymentStatus', width: 18 });
  }
  if (level === 'full') {
    columns.push(
      { header: 'Coût total (FCFA)', key: 'totalAmount', width: 18 },
      { header: 'Montant payé (FCFA)', key: 'paidAmount', width: 20 },
      { header: 'Reste à payer (FCFA)', key: 'remainingAmount', width: 20 },
      { header: 'Progression (%)', key: 'progress', width: 16 },
    );
  }

  sheet.columns = columns;

  const headerRow = sheet.getRow(1);
  headerRow.font = HEADER_FONT;
  headerRow.fill = HEADER_FILL;
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  for (const row of rows) {
    const totalAmount = row.scheduleTotalAmount ?? 0;
    const paidAmount = row.schedulePaidAmount ?? 0;
    const remainingAmount = row.scheduleRemainingAmount ?? 0;
    const progressRatio = totalAmount > 0 ? Math.min(1, Math.max(0, paidAmount / totalAmount)) : 0;

    const data: Record<string, ExcelJS.CellValue> = {
      matricule: row.matricule,
      firstName: row.firstName,
      lastName: row.lastName,
      gender: row.gender === 'Female' ? 'Féminin' : 'Masculin',
      contact: row.contact || '',
      email: row.email || '',
      centerName: row.centerName,
      formationName: row.formationName,
      className: row.className,
      currentStatus: STUDENT_STATUS_LABELS[row.currentStatus] ?? row.currentStatus,
      enrollmentDate: row.enrollmentDate ? new Date(row.enrollmentDate) : null,
    };

    if (level !== 'none') {
      data.paymentStatus = row.liveStatus ? PAYMENT_STATUS_LABELS[row.liveStatus] ?? row.liveStatus : '';
    }
    if (level === 'full') {
      data.totalAmount = row.scheduleTotalAmount !== null ? totalAmount : null;
      data.paidAmount = row.schedulePaidAmount !== null ? paidAmount : null;
      data.remainingAmount = row.scheduleRemainingAmount !== null ? remainingAmount : null;
      data.progress = row.scheduleTotalAmount !== null ? progressRatio : null;
    }

    const added = sheet.addRow(data);
    added.alignment = { vertical: 'middle' };

    if (level !== 'none') {
      const paymentCell = added.getCell('paymentStatus');
      if (row.liveStatus === 'en_retard' || row.liveStatus === 'abandonne') {
        paymentCell.font = { color: { argb: 'FFB91C1C' }, bold: true };
      } else if (row.liveStatus === 'solde') {
        paymentCell.font = { color: { argb: 'FF15803D' }, bold: true };
      } else if (row.liveStatus === 'suspendu') {
        paymentCell.font = { color: { argb: 'FFB45309' }, bold: true };
      }
    }
  }

  sheet.getColumn('enrollmentDate').numFmt = 'dd/mm/yyyy';
  sheet.getColumn('contact').numFmt = '@';
  if (level === 'full') {
    sheet.getColumn('totalAmount').numFmt = '#,##0';
    sheet.getColumn('paidAmount').numFmt = '#,##0';
    sheet.getColumn('remainingAmount').numFmt = '#,##0';
    sheet.getColumn('progress').numFmt = '0%';
  }

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: xlsxResponseHeaders(`etudiants-${dateStr}.xlsx`),
  });
}, { permission: { resource: 'students', action: 'read' } });

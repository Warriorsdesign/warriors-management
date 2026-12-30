export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { withApiRoute } from '@/lib/api/handler';
import { createFormationSchema } from '@/lib/validation/formations';
import { loadFormationCenters, regenerateLevels, toFormationDTO } from '@/lib/business/formations';
import { assertOrgCenters } from '@/lib/db/scoped';
import { parseCenterIds } from '@/lib/api/centerFilter';
import { formations, formationCenters, classGroups, students } from '@/lib/db/schema';
import { and, eq, ilike, asc, inArray, isNull, count } from 'drizzle-orm';

// Seuls les étudiants effectivement en cours sont comptés sur la carte de formation
// (les abandons, formations terminées et suspensions sont exclus).
const EN_COURS_STATUSES = ['en_cours', 'nouvel_inscrit', 'reinscrit', 'niveau_terminee'];

export const GET = withApiRoute(async (_req, { tx, orgId, scope, searchParams }) => {
  const search = searchParams.get('search')?.trim();
  const centerIds = scope.effective(parseCenterIds(searchParams));
  const filters = [eq(formations.organizationId, orgId), isNull(formations.archivedAt)];
  if (search) filters.push(ilike(formations.name, `%${search}%`));
  if (centerIds.length) {
    const links = await tx.select({ formationId: formationCenters.formationId }).from(formationCenters).where(inArray(formationCenters.centerId, centerIds));
    const ids = Array.from(new Set(links.map((link) => link.formationId)));
    filters.push(ids.length ? inArray(formations.id, ids) : eq(formations.id, '__aucune_formation__'));
  }
  const rows = await tx.select().from(formations).where(and(...filters)).orderBy(asc(formations.name));

  const formationIds = rows.map((f) => f.id);
  const classesCountMap = new Map<string, number>();
  const activeStudentsCountMap = new Map<string, number>();

  if (formationIds.length > 0) {
    const classFilters = [
      eq(classGroups.organizationId, orgId),
      isNull(classGroups.archivedAt),
      inArray(classGroups.formationId, formationIds),
      ...(centerIds.length ? [inArray(classGroups.centerId, centerIds)] : []),
    ];

    const [classCounts, studentCounts] = await Promise.all([
      tx
        .select({ formationId: classGroups.formationId, value: count() })
        .from(classGroups)
        .where(and(...classFilters))
        .groupBy(classGroups.formationId),
      tx
        .select({ formationId: classGroups.formationId, value: count() })
        .from(students)
        .innerJoin(classGroups, eq(classGroups.id, students.classId))
        .where(
          and(
            eq(students.organizationId, orgId),
            isNull(students.archivedAt),
            isNull(classGroups.archivedAt),
            inArray(students.currentStatus, EN_COURS_STATUSES),
            inArray(classGroups.formationId, formationIds),
            ...(centerIds.length ? [inArray(classGroups.centerId, centerIds)] : []),
          ),
        )
        .groupBy(classGroups.formationId),
    ]);

    for (const row of classCounts) {
      classesCountMap.set(row.formationId, Number(row.value ?? 0));
    }
    for (const row of studentCounts) {
      activeStudentsCountMap.set(row.formationId, Number(row.value ?? 0));
    }
  }

  const data = await Promise.all(rows.map(async (formation) => {
    const { centers: formationCenterList, centerCount } = await loadFormationCenters(tx, formation.id, scope);
    return {
      ...toFormationDTO({ ...formation, centers: formationCenterList, centerCount }),
      classesCount: classesCountMap.get(formation.id) ?? 0,
      activeStudentsCount: activeStudentsCountMap.get(formation.id) ?? 0,
    };
  }));
  return NextResponse.json({ data });
}, { permission: { resource: 'formations', action: 'read' } });

export const POST = withApiRoute(async (req, { tx, orgId, scope }) => {
  const { centerIds, ...body } = createFormationSchema.parse(await req.json());
  await assertOrgCenters(tx, orgId, centerIds);
  scope.assertAssignableCenters(centerIds);
  const levels = body.hasLevels ? regenerateLevels(null, body.levelCount!) : [];
  const [formation] = await tx.insert(formations).values({
    ...body,
    levels,
    organizationId: orgId,
  }).returning();
  await Promise.all(centerIds.map((centerId) => tx.insert(formationCenters).values({ formationId: formation.id, centerId })));
  const { centers: formationCenterList, centerCount } = await loadFormationCenters(tx, formation.id, scope);
  const dto = {
    ...toFormationDTO({ ...formation, centers: formationCenterList, centerCount }),
    classesCount: 0,
    activeStudentsCount: 0,
  };
  return NextResponse.json(dto, { status: 201 });
}, { permission: { resource: 'formations', action: 'write' } });

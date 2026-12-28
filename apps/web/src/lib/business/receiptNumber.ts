import { sql } from 'drizzle-orm';
import type { TenantClient } from '@/lib/db-types';

function yearSuffix(date: Date): string {
  return String(date.getFullYear()).slice(-2);
}

/** Formate un numéro de reçu séquentiel au format RC-AA-0001 (ex : RC-26-0001). */
export function formatReceiptNumber(date: Date, sequence: number): string {
  return `RC-${yearSuffix(date)}-${String(sequence).padStart(4, '0')}`;
}

async function nextSequenceStart(tx: TenantClient, orgId: string, yy: string): Promise<number> {
  // Verrou consultatif borné à la transaction : empêche deux encaissements simultanés
  // de la même organisation et année d'obtenir le même numéro de reçu.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`receipt:${orgId}:${yy}`}))`);

  const pattern = `^RC-${yy}-[0-9]+$`;
  const result = await tx.execute<{ max_seq: number | string | null }>(sql`
    SELECT MAX(CAST(split_part("receiptNumber", '-', 3) AS INTEGER)) AS max_seq
    FROM "Payment"
    WHERE "organizationId" = ${orgId}
      AND "receiptNumber" ~ ${pattern}
  `);
  const rows = Array.isArray(result) ? result : ((result as { rows?: { max_seq: number | string | null }[] }).rows ?? []);
  const rawMax = rows[0]?.max_seq;
  return rawMax ? Number(rawMax) : 0;
}

/**
 * Génère le prochain numéro de reçu séquentiel RC-AA-XXXX pour une organisation et une date.
 * À appeler impérativement à l'intérieur d'une transaction tenant (`withApiRoute` / `withTenantTx`).
 */
export async function generateReceiptNumber(
  tx: TenantClient,
  orgId: string,
  date: Date = new Date()
): Promise<string> {
  const yy = yearSuffix(date);
  const currentMax = await nextSequenceStart(tx, orgId, yy);
  return formatReceiptNumber(date, currentMax + 1);
}

/**
 * Variante en lot pour l'import Excel : verrouille les années concernées dans l'ordre croissant
 * (évite tout interblocage) et renvoie un tableau aligné 1:1 avec `dates`.
 */
export async function generateReceiptNumbersBatch(
  tx: TenantClient,
  orgId: string,
  dates: Date[]
): Promise<string[]> {
  if (dates.length === 0) return [];

  const uniqueYears = Array.from(new Set(dates.map(yearSuffix))).sort();
  const counters = new Map<string, number>();

  for (const yy of uniqueYears) {
    counters.set(yy, await nextSequenceStart(tx, orgId, yy));
  }

  return dates.map((d) => {
    const yy = yearSuffix(d);
    const next = (counters.get(yy) ?? 0) + 1;
    counters.set(yy, next);
    return `RC-${yy}-${String(next).padStart(4, '0')}`;
  });
}

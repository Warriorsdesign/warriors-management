-- Numéro de reçu séquentiel par organisation et par année : RC-AA-0001 (ex : RC-26-0001).
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptNumber" TEXT;

-- Numérotation rétroactive des paiements existants par ordre chronologique dans chaque (organisation, année).
WITH numbered AS (
  SELECT
    id,
    'RC-' || to_char("date", 'YY') || '-' || LPAD(
      ROW_NUMBER() OVER (
        PARTITION BY "organizationId", EXTRACT(YEAR FROM "date")
        ORDER BY "date" ASC, "createdAt" ASC, id ASC
      )::text,
      4,
      '0'
    ) AS rn
  FROM "Payment"
  WHERE "receiptNumber" IS NULL
)
UPDATE "Payment" p
SET "receiptNumber" = n.rn
FROM numbered n
WHERE p.id = n.id;

-- Unicité du numéro de reçu par organisation (uniquement lorsqu'il est renseigné).
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_organizationId_receiptNumber_key"
  ON "Payment" ("organizationId", "receiptNumber")
  WHERE "receiptNumber" IS NOT NULL;

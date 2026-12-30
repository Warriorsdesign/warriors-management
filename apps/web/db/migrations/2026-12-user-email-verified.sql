ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);

-- Les administrateurs déjà existants sont considérés comme vérifiés pour ne bloquer aucun compte actif.
UPDATE "User"
SET "emailVerifiedAt" = COALESCE("lastLoginAt", "createdAt", NOW())
WHERE 'ADMIN' = ANY("roles") AND "emailVerifiedAt" IS NULL;

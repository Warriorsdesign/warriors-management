-- Archivage réversible (soft delete) sur les 6 tables métier principales
ALTER TABLE "User"       ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "archivedById" TEXT;
ALTER TABLE "Formation"  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "archivedById" TEXT;
ALTER TABLE "ClassGroup" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "archivedById" TEXT;
ALTER TABLE "Student"    ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "archivedById" TEXT;
ALTER TABLE "Payment"    ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "archivedById" TEXT;
ALTER TABLE "Expense"    ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "archivedById" TEXT;

-- Demandes de validation administrateur (motif obligatoire)
CREATE TABLE IF NOT EXISTS "ApprovalRequest" (
  "id"            TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "actionType"    TEXT NOT NULL,
  "resourceType"  TEXT NOT NULL,
  "resourceId"    TEXT NOT NULL,
  "resourceLabel" TEXT NOT NULL,
  "payload"       JSONB,
  "snapshot"      JSONB,
  "reason"        TEXT NOT NULL,
  "status"        TEXT NOT NULL DEFAULT 'pending',
  "requestedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "reviewedById"  TEXT REFERENCES "User"("id") ON DELETE SET NULL,
  "reviewedAt"    TIMESTAMP(3),
  "reviewNote"    TEXT,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW(),
  "updatedAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "ApprovalRequest_org_status_createdAt_idx"
  ON "ApprovalRequest" ("organizationId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "ApprovalRequest_org_resource_idx"
  ON "ApprovalRequest" ("organizationId", "resourceType", "resourceId");

-- Notifications internes (cloche de la barre supérieure + page Validations)
CREATE TABLE IF NOT EXISTS "AdminNotification" (
  "id"                TEXT PRIMARY KEY,
  "organizationId"    TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "recipientId"       TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "actorId"           TEXT REFERENCES "User"("id") ON DELETE SET NULL,
  "kind"              TEXT NOT NULL,
  "title"             TEXT NOT NULL,
  "message"           TEXT NOT NULL,
  "href"              TEXT,
  "approvalRequestId" TEXT REFERENCES "ApprovalRequest"("id") ON DELETE SET NULL,
  "readAt"            TIMESTAMP(3),
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "AdminNotification_recipient_idx"
  ON "AdminNotification" ("organizationId", "recipientId", "readAt", "createdAt");

-- Sécurité multi-tenant (RLS) alignée sur le rôle applicatif app_user
ALTER TABLE "ApprovalRequest"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApprovalRequest"   FORCE  ROW LEVEL SECURITY;
ALTER TABLE "AdminNotification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdminNotification" FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_approvalrequest ON "ApprovalRequest";
CREATE POLICY tenant_isolation_approvalrequest ON "ApprovalRequest"
  FOR ALL TO app_user
  USING ("organizationId" = current_setting('app.org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.org_id', true));

DROP POLICY IF EXISTS tenant_isolation_adminnotification ON "AdminNotification";
CREATE POLICY tenant_isolation_adminnotification ON "AdminNotification"
  FOR ALL TO app_user
  USING ("organizationId" = current_setting('app.org_id', true))
  WITH CHECK ("organizationId" = current_setting('app.org_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "ApprovalRequest", "AdminNotification" TO app_user;

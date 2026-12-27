CREATE TABLE IF NOT EXISTS "EmailVerification" (
  "id" text PRIMARY KEY NOT NULL,
  "email" text NOT NULL,
  "codeHash" text NOT NULL,
  "expiresAt" timestamp (3) NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "verifiedAt" timestamp (3),
  "createdAt" timestamp (3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS "EmailVerification_email_idx" ON "EmailVerification" ("email");
CREATE INDEX IF NOT EXISTS "EmailVerification_expiresAt_idx" ON "EmailVerification" ("expiresAt");

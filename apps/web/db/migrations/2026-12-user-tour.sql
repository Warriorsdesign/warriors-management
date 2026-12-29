-- Visite guidée de découverte de l'application (mémorisée par utilisateur).
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "tourCompletedAt" TIMESTAMP(3);

ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'manager';

CREATE TABLE "TrainingRequest" (
  "id" TEXT PRIMARY KEY,
  "managerId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "crew" JSONB NOT NULL
);

CREATE INDEX "TrainingRequest_managerId_idx" ON "TrainingRequest"("managerId");

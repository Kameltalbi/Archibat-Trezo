-- Ajouts uniquement. Aucune table existante n’est vidée ni remplacée.
DO $$ BEGIN
  CREATE TYPE "ExpectedReceiptStatus" AS ENUM ('PLANNED', 'COLLECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "ExpectedReceipt" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT,
    "clientId" TEXT,
    "label" TEXT NOT NULL,
    "amountMillimes" INTEGER NOT NULL,
    "plannedDate" TIMESTAMP(3) NOT NULL,
    "status" "ExpectedReceiptStatus" NOT NULL DEFAULT 'PLANNED',
    "collectedAt" TIMESTAMP(3),
    "movementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExpectedReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ExpectedReceipt_movementId_key" ON "ExpectedReceipt"("movementId");
CREATE INDEX IF NOT EXISTS "ExpectedReceipt_organizationId_plannedDate_idx" ON "ExpectedReceipt"("organizationId", "plannedDate");
CREATE INDEX IF NOT EXISTS "AccessToken_userId_idx" ON "AccessToken"("userId");

DO $$ BEGIN
  ALTER TABLE "ExpectedReceipt"
    ADD CONSTRAINT "ExpectedReceipt_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ExpectedReceipt"
    ADD CONSTRAINT "ExpectedReceipt_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ExpectedReceipt"
    ADD CONSTRAINT "ExpectedReceipt_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ExpectedReceipt"
    ADD CONSTRAINT "ExpectedReceipt_movementId_fkey"
    FOREIGN KEY ("movementId") REFERENCES "FinancialMovement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

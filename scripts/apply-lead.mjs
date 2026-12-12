/**
 * Applies the additive Lead migration at deploy time.
 *
 * The production database was created with `prisma db push`, so it has tables but no
 * `_prisma_migrations` history, and `prisma migrate deploy` refuses to run (P3005).
 * This applies the same two statements the migration file contains, both idempotent,
 * so it is safe on every deploy and it never touches an existing table.
 */
import { PrismaClient } from "@prisma/client";

const statements = [
  `CREATE TABLE IF NOT EXISTS "Lead" (
      "id" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "phone" TEXT NOT NULL,
      "siteUrl" TEXT,
      "source" TEXT NOT NULL DEFAULT 'landing',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "Lead_createdAt_idx" ON "Lead"("createdAt")`,
];

const prisma = new PrismaClient();
try {
  for (const sql of statements) await prisma.$executeRawUnsafe(sql);
  console.log("Lead table ready");
} catch (error) {
  console.error("Could not apply the Lead migration:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

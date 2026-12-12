/**
 * One-off cleanup: removes the empty "Lead" table that the 8:59 deploy created
 * before the lead form moved to Web3Forms. It refuses to drop anything that has
 * rows, and it is removed from the build command in the very next commit.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
try {
  const rows = await prisma.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "Lead"`);
  const count = Array.isArray(rows) ? Number(rows[0]?.n ?? -1) : -1;
  console.log(`Lead rows: ${count}`);
  if (count !== 0) {
    console.error(`Refusing to drop: the table has ${count} rows.`);
    process.exitCode = 1;
  } else {
    await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "Lead"`);
    console.log("Lead table dropped");
  }
} catch (error) {
  console.error("Could not inspect the Lead table:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

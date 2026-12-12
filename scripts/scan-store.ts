/**
 * Run the engine against a domain and store it in the database DATABASE_URL
 * points at, exactly as the app does. For local and branch databases only.
 *   npx tsx scripts/scan-store.ts nodejs.org you@example.com
 */
import { PrismaClient } from '@prisma/client';
import { runAudit } from '../lib/engine/run';
import { persistScan } from '../lib/engine/evidence';

async function main() {
  const [target, email = 'local@krillo.test'] = process.argv.slice(2);
  if (!target) throw new Error('usage: tsx scripts/scan-store.ts <domain> [email]');
  if (/neon\.tech|supabase\.co|amazonaws/.test(process.env.DATABASE_URL ?? '') && !process.env.KRILLO_ALLOW_REMOTE) {
    throw new Error('DATABASE_URL looks like a hosted database. This script is for local and branch databases.');
  }
  const prisma = new PrismaClient();
  const user = await prisma.user.upsert({ where: { email }, create: { email, name: 'Local tester' }, update: {} });
  const result = await runAudit(target, { psiKey: process.env.PAGESPEED_API_KEY });
  const stored = await persistScan(prisma, result, { userId: user.id });
  console.log(JSON.stringify({ host: result.host, ...stored, scanMs: result.timing.totalMs }));
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });

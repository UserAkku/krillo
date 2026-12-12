/**
 * Scans a real site and writes the published sample report (the landing panel
 * and /sample) to lib/engine/sample.json. Nothing in it is typed by hand.
 *   npx tsx scripts/make-sample.ts www.krillo.tech
 */
import fs from 'node:fs';
import path from 'node:path';
import { runAudit } from '../lib/engine/run';
import { toReportSnapshot } from '../lib/report/snapshot';

async function main() {
  const target = process.argv[2];
  if (!target) throw new Error('usage: tsx scripts/make-sample.ts <domain>');
  const result = await runAudit(target, { psiKey: process.env.PAGESPEED_API_KEY });
  const snapshot = toReportSnapshot(result);
  const out = path.join(process.cwd(), 'lib/engine/sample.json');
  fs.writeFileSync(out, JSON.stringify(snapshot, null, 1) + '\n');
  console.log(`wrote ${out}: ${snapshot.audit.host}, ${snapshot.findings.length} findings, ${snapshot.checks.length} checks`);
}
main().catch((e) => { console.error(e); process.exit(1); });

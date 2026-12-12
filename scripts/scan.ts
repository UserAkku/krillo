/**
 * Run the engine against one site from the command line and print what it
 * measured. No database is touched.
 *   npx tsx scripts/scan.ts nodejs.org [--json]
 */
import { runAudit } from '../lib/engine/run';

async function main() {
  const target = process.argv[2];
  if (!target) throw new Error('usage: tsx scripts/scan.ts <domain> [--json]');
  const res = await runAudit(target, { psiKey: process.env.PAGESPEED_API_KEY });
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ ...res, artefacts: res.artefacts.map((a) => ({ ...a, body: `[${a.body.length} chars]` })) }, null, 2));
    return;
  }
  console.log(`\n${res.host}  ${res.headline}\n${res.verdict}\n`);
  for (const p of res.pillars) {
    console.log(`  ${p.label.padEnd(14)} ${p.state === 'measured' ? `${p.passed}/${p.measured} passed` : 'NOT MEASURED'}  (${p.unmeasured.length} unmeasured, ${p.notApplicable} n/a)`);
  }
  const counts: Record<string, number> = {};
  for (const c of res.checks) counts[c.status] = (counts[c.status] ?? 0) + 1;
  console.log('\n  statuses:', counts);
  console.log(`  findings: ${res.findings.length}, artefacts: ${res.artefacts.length}, timing: ${JSON.stringify(res.timing)}\n`);
  for (const c of res.checks) {
    const ev = c.evidence[0];
    console.log(`  ${c.status.padEnd(14)} ${c.checkId.padEnd(30)} ${c.reason ? 'reason: ' + c.reason.slice(0, 90) : ev ? `[${ev.artefact} ${JSON.stringify(ev.locator)}] ${ev.excerpt.slice(0, 90)}` : ''}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });

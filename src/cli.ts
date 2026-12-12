import { runAudit } from './engine/run';
import { fmtBytes } from './engine/checks/speed';

const url = process.argv[2];
if (!url) {
  console.error('usage: node dist/cli.mjs https://example.com');
  process.exit(1);
}
const jsonMode = process.argv.includes('--json');
const t0 = Date.now();
const result = await runAudit(url, {
  onProgress: (step, pct) => process.stderr.write(`  [${String(pct).padStart(3)}%] ${step}\n`),
});
if (jsonMode) { console.log(JSON.stringify(result)); process.exit(0); }
console.log(`\n${result.host}  score ${result.score}/100 (${result.grade})  in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`pages crawled ${result.facts.pagesCrawled} / found ${result.facts.pagesFound}, assets ${result.facts.assetsScanned}, weight ${fmtBytes(result.facts.totalWeight)}`);
console.log(`psi: ${JSON.stringify(result.facts.psi)}`);
console.log(`\n${result.headline}\n${result.verdict}\n`);
for (const p of result.pillars) console.log(`  ${p.label.padEnd(14)} ${String(p.score).padStart(3)}  ${p.findings.length} findings  ${p.line}`);
console.log('\nTOP 3');
for (const f of result.top) console.log(`  [${f.severity}] ${f.title}\n      ${f.evidence.slice(0, 200)}\n      fix: ${f.fix[0]} (${f.effortMinutes} min)`);
console.log('\nALL FINDINGS');
for (const p of result.pillars) for (const f of p.findings) console.log(`  ${p.pillar.padEnd(6)} ${f.severity.padEnd(8)} ${f.id.padEnd(30)} ${f.title}`);
console.log(`\n${result.findings.length} findings total, ${result.durationMs}ms`);

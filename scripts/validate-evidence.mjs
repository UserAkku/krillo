/**
 * Fails the build if any finding can ship without evidence.
 *
 * Two checks:
 *  1. Every finding in the engine's recorded sample result cites non-empty evidence.
 *  2. Every finding pushed in lib/engine/checks/*.ts carries an `evidence` field.
 *
 * A number on the report that no check produced, and no evidence backs, is the
 * bug this guard exists to prevent.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const problems = [];

// 1. the recorded sample result
const samplePath = path.join(root, "lib/engine/sample.json");
if (!fs.existsSync(samplePath)) {
  problems.push("lib/engine/sample.json is missing, so no finding could be checked");
} else {
  const sample = JSON.parse(fs.readFileSync(samplePath, "utf8"));
  const findings = Array.isArray(sample.findings) ? sample.findings : [];
  if (findings.length === 0) problems.push("sample result has no findings to check");
  for (const f of findings) {
    const id = f?.id ?? "(no id)";
    if (!f?.id) problems.push(`sample finding "${f?.title ?? "?"}" has no check id`);
    if (typeof f?.evidence !== "string" || f.evidence.trim().length === 0) {
      problems.push(`sample finding ${id} has no evidence`);
    }
  }
}

// 2. every pushed finding in the check sources
const checksDir = path.join(root, "lib/engine/checks");
for (const file of fs.readdirSync(checksDir).filter((f) => f.endsWith(".ts"))) {
  const src = fs.readFileSync(path.join(checksDir, file), "utf8");
  const blocks = src.split("out.push({").slice(1);
  blocks.forEach((block, i) => {
    const body = block.slice(0, block.indexOf("\n    });") + 1 || 800);
    const idMatch = body.match(/id:\s*['"]([^'"]+)['"]/);
    if (!/evidence\s*:/.test(body)) {
      problems.push(`${file}: finding ${idMatch ? idMatch[1] : `#${i + 1}`} is pushed without an evidence field`);
    }
  });
}

if (problems.length > 0) {
  console.error("Evidence validation failed. Every finding must carry its evidence.\n");
  for (const p of problems) console.error("  - " + p);
  process.exit(1);
}

console.log("Evidence validation passed: every finding carries evidence.");

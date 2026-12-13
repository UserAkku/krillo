import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivateReport } from "../components/report/PrivateReport";
import { getAuditAccess, getAuditForViewer } from "../lib/audit-access";
import { prisma } from "../lib/prisma";

const audit = {
  id: "abc123",
  userId: "owner",
  isPublic: false,
  hostname: "secret.example",
  issues: [{ title: "Missing canonical tag" }],
};

function stubAudit(t: TestContext, row: typeof audit | null) {
  const original = prisma.audit.findUnique;
  t.after(() => { prisma.audit.findUnique = original; });
  Object.assign(prisma.audit, { findUnique: async () => row });
}

test("an unknown audit is missing", async (t) => {
  stubAudit(t, null);
  assert.deepEqual(await getAuditAccess("unknown"), { status: "missing" });
  assert.equal(await getAuditForViewer("unknown"), null);
});

test("only the owner can open a private audit", async (t) => {
  stubAudit(t, audit);
  for (const viewer of [null, "other"]) {
    assert.deepEqual(await getAuditAccess(audit.id, viewer), { status: "private" });
    assert.equal(await getAuditForViewer(audit.id, viewer), null);
  }
  assert.deepEqual(await getAuditAccess(audit.id, "owner"), { status: "ok", audit });
});

test("signed-out visitors can open public audits", async (t) => {
  const shared = { ...audit, isPublic: true };
  stubAudit(t, shared);
  assert.deepEqual(await getAuditAccess(shared.id), { status: "ok", audit: shared });
});

test("the private page links back through sign-in without revealing report content", () => {
  const html = renderToStaticMarkup(<PrivateReport id={audit.id} />);
  assert.ok(html.includes('href="/login?next=%2Faudit%2Fabc123"'));
  assert.ok(html.includes("This report is private."));
  assert.ok(html.includes('href="/#audit"'));
  assert.ok(!html.includes(audit.hostname));
  for (const issue of audit.issues) assert.ok(!html.includes(issue.title));
});

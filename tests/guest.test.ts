import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { addressKey, claimCookie, claimOnSignIn, limitMessage } from '../lib/scan/guest';

process.env.AUTH_SECRET = 'guest-test-only';

test('one audit per Kolkata calendar day, independent of UTC midnight', () => {
  const last = new Date('2026-12-12T23:59Z');
  const message = limitMessage(last, false, new Date('2026-12-13T18:29:59Z'));
  assert.match(message!, /One anonymous audit per IP address per day.*midnight IST.*Sign in/);
  assert.equal(limitMessage(last, false, new Date('2026-12-13T18:30Z')), null);
});

test('three-minute cooldown survives midnight and failures, failed runs release the daily slot', () => {
  const last = new Date('2026-12-12T18:29Z');
  for (const failed of [true, false]) {
    assert.match(limitMessage(last, failed, new Date('2026-12-12T18:31:59Z'))!, /three minutes/);
    assert.equal(limitMessage(last, failed, new Date('2026-12-12T18:32Z')), null);
  }
  assert.equal(limitMessage(new Date('2026-12-12T17:00Z'), true, last), null);
});

test('IP keys are canonical and do not retain the address', () => {
  const key = (ip: string) => addressKey(new Headers({ 'x-forwarded-for': ip }));
  assert.match(key('192.0.2.1'), /^[0-9a-f]{64}$/);
  assert.equal(key('::1'), key('0:0:0:0:0:0:0:1'));
  assert.throws(() => key('192.0.2.1, 192.0.2.2'));
});

test('sign-in accepts only unexpired browser proof bound to the specific report', async () => {
  const cookie = claimCookie('first');
  const calls: unknown[] = [];
  const db = { audit: { updateMany: async (args: unknown) => calls.push(args) } } as unknown as typeof import('../lib/prisma').prisma;
  await claimOnSignIn('owner', [], db);
  await claimOnSignIn('owner', [claimCookie('expired', 1), { ...cookie, name: 'krillo-claim-other' }], db);
  assert.equal(calls.length, 0);
  await claimOnSignIn('owner', [cookie], db);
  assert.deepEqual(calls, [{
    where: { id: { in: ['first'] }, userId: null, isGuest: true },
    data: { userId: 'owner', isGuest: false },
  }]);
});

// Opt in only against a disposable local schema. Leaves fixtures intact.
const local = process.env.KRILLO_GUEST_TEST && /^postgresql:\/\/[^/]*@127\.0\.0\.1:/.test(process.env.DATABASE_URL ?? '');
test('concurrent guest scans produce one public report, claimed once without rerunning', { skip: !local }, async () => {
  const { prisma } = await import('../lib/prisma');
  const { runAndStoreScan } = await import('../lib/scan/service');
  const { getAuditForViewer, serializeAudit } = await import('../lib/audit-access');
  const { installFixtureFetch } = await import('./fixtures/sites');
  const restore = installFixtureFetch({ psi: 'field' });
  try {
    const ipHash = randomUUID();
    const results = await Promise.all([1, 2].map(() => runAndStoreScan('shop.test', { ipHash })));
    assert.deepEqual(results.map(r => r.ok ? 200 : r.status).sort(), [200, 429]);
    const success = results.find(r => r.ok);
    assert.ok(success?.ok);
    const id = success.stored.auditId;
    const shared = await getAuditForViewer(id, null);
    assert.ok(shared?.isPublic && shared.isGuest);
    const user = await prisma.user.create({ data: { email: randomUUID() + '@example.test' } });
    const cookie = claimCookie(id);
    await claimOnSignIn(user.id, [cookie]);
    await claimOnSignIn('another', [cookie]);
    const dashboard = await prisma.audit.findMany({ where: { userId: user.id } });
    assert.deepEqual(dashboard.map(a => a.id), [id]);
    const publicReport = await getAuditForViewer(id, null);
    assert.ok(publicReport && !publicReport.isGuest);
    const json = JSON.stringify(serializeAudit(publicReport));
    for (const secret of [ipHash, user.id, user.email, cookie.value]) assert.ok(!json.includes(secret));
  } finally {
    restore();
  }
});

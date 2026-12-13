import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { prisma } from '@/lib/prisma';

const day = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata' });
const cooldown = 3 * 60_000;
const lifetime = 7 * 86400;
const prefix = 'krillo-claim-';

function digest(value: string) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('Missing server secret');
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function addressKey(headers: Headers) {
  // Vercel overwrites x-forwarded-for. Other deployments must have a trusted
  // reverse proxy replace the header with a single address.
  const raw = headers.get('x-forwarded-for')?.trim() ||
    (process.env.NODE_ENV === 'development' ? '127.0.0.1' : '');
  if (!isIP(raw)) throw new Error('Missing client address');
  const ip = isIP(raw) === 6 ? new URL(`http://[${raw}]`).hostname : raw;
  return digest('scan-ip:' + ip);
}

export function limitMessage(last: Date, failed: boolean, now: Date) {
  const daily = !failed && day.format(last) === day.format(now);
  const remaining = last.getTime() + cooldown - now.getTime();
  if (!daily && remaining <= 0) return null;
  const wait = remaining > 0
    ? ` Scans must also be three minutes apart (${Math.ceil(remaining / 1000)} seconds left).`
    : '';
  return (daily ? 'Daily limit reached. ' : '') +
    'One anonymous audit per IP address per day. The limit resets at midnight IST (Asia/Kolkata).' +
    wait + ' Sign in to remove these anonymous limits.';
}

export async function reserve(ipHash: string) {
  // Serialize only admission, never hold a connection during the scan.
  return prisma.$transaction(async tx => {
    const startedAt = new Date();
    const inserted = await tx.anonymousLimit.createMany({
      data: [{ ipHash, startedAt }], skipDuplicates: true,
    });
    if (!inserted.count) {
      const [last] = await tx.$queryRaw<{ startedAt: Date; failed: boolean }[]>`
        SELECT "startedAt", failed FROM "AnonymousLimit" WHERE "ipHash" = ${ipHash} FOR UPDATE`;
      const error = limitMessage(last.startedAt, last.failed, startedAt);
      if (error) return { error } as const;
      await tx.anonymousLimit.update({ where: { ipHash }, data: { startedAt, failed: false } });
    }
    return { ipHash, startedAt } as const;
  });
}

export function claimCookie(id: string, now = Date.now()) {
  const expires = now + lifetime * 1000;
  return {
    name: prefix + id,
    value: `${expires}.${digest(`claim:${id}:${expires}`)}`,
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const, path: '/', maxAge: lifetime,
  };
}

export async function claimOnSignIn(userId: string, cookies: { name: string; value: string }[], db = prisma) {
  const ids: string[] = [];
  for (const { name, value } of cookies) {
    if (!name.startsWith(prefix)) continue;
    const id = name.slice(prefix.length);
    const [expires, signature] = value.split('.');
    if (!/^\d{13}$/.test(expires) || Number(expires) <= Date.now() || !/^[a-f0-9]{64}$/.test(signature)) continue;
    if (timingSafeEqual(Buffer.from(signature), Buffer.from(digest(`claim:${id}:${expires}`)))) ids.push(id);
  }
  if (ids.length) {
    await db.audit.updateMany({
      where: { id: { in: ids }, userId: null, isGuest: true },
      data: { userId, isGuest: false },
    });
  }
}

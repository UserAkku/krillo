import { setBlobModule } from './store';

let ready: Promise<typeof import('./index')> | null = null;

async function app() {
  if (!ready) {
    ready = (async () => {
      try {
        const blob = await import('@vercel/blob');
        setBlobModule(blob);
      } catch (err) {
        const { blobStatus } = await import('./store');
        blobStatus.loaded = false;
        blobStatus.env = Boolean((globalThis as any).process?.env?.BLOB_STORE_ID);
        blobStatus.error = err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160);
      }
      return import('./index');
    })();
  }
  return ready;
}

/** Vercel Node function adapter: Node req/res in, Web Request/Response out. */
export default async function vercelHandler(req: any, res: any): Promise<void> {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const url = `${proto}://${host}${req.url}`;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(',') : String(v);
  const request = new Request(url, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
  });
  const { handle } = await app();
  const response = await handle(request, {});
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await response.arrayBuffer()));
}

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { handle } from './index';

const PORT = Number(process.env.PORT || 8787);
const ROOT = process.env.PUBLIC_DIR || join(process.cwd(), 'public');

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
};

async function tryStatic(pathname: string): Promise<Response | null> {
  const rel = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, rel);
  if (!file.startsWith(ROOT)) return null;
  try {
    const data = await readFile(file);
    const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
    const cache = /\.(woff2|png|svg)$/.test(file) ? 'public, max-age=31536000, immutable' : 'public, max-age=300';
    return new Response(data, { headers: { 'content-type': type, 'cache-control': cache } });
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const host = req.headers.host || 'localhost';
  const url = `http://${host}${req.url}`;
  const method = req.method || 'GET';
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;

  if (method === 'GET') {
    const staticRes = await tryStatic(new URL(url).pathname);
    if (staticRes) {
      res.writeHead(staticRes.status, Object.fromEntries(staticRes.headers.entries()));
      res.end(Buffer.from(await staticRes.arrayBuffer()));
      return;
    }
  }

  const request = new Request(url, {
    method,
    headers: req.headers as Record<string, string>,
    body: method === 'GET' || method === 'HEAD' ? undefined : body,
  });
  const response = await handle(request, {});
  const headers: Record<string, string> = {};
  response.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(response.status, headers);
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => console.log(`krillo on http://localhost:${PORT}`));

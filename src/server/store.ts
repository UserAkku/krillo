import type { AuditResult } from '../engine/types';

export interface StoredAudit {
  id: string;
  host: string;
  url: string;
  createdAt: string;
  result: AuditResult;
}

export interface WaitlistEntry {
  email: string;
  site: string;
  intent: string;
  createdAt: string;
  source: string;
  lastSentAt?: string;
  lastScore?: number;
}

export interface Store {
  readonly name?: string;
  saveAudit(a: StoredAudit): Promise<void>;
  getAudit(id: string): Promise<StoredAudit | null>;
  latestForHost(host: string, maxAgeMs: number): Promise<StoredAudit | null>;
  addWaitlist(e: WaitlistEntry): Promise<{ position: number; duplicate: boolean }>;
  putWaitlist?(e: WaitlistEntry): Promise<void>;
  allWaitlist?(): Promise<WaitlistEntry[]>;
}

const AUDIT_TTL = 1000 * 60 * 60 * 6;
const MAX_AUDITS = 400;

export class MemoryStore implements Store {
  readonly name = 'memory';
  protected audits = new Map<string, StoredAudit>();
  protected waitlist = new Map<string, WaitlistEntry>();

  async saveAudit(a: StoredAudit): Promise<void> {
    this.audits.set(a.id, a);
    if (this.audits.size > MAX_AUDITS) {
      const oldest = [...this.audits.values()]
        .sort((x, y) => x.createdAt.localeCompare(y.createdAt))
        .slice(0, 50);
      for (const o of oldest) this.audits.delete(o.id);
    }
  }

  async getAudit(id: string): Promise<StoredAudit | null> {
    const hit = this.audits.get(id);
    if (!hit) return null;
    if (Date.now() - new Date(hit.createdAt).getTime() > AUDIT_TTL) return null;
    return hit;
  }

  async latestForHost(host: string, maxAgeMs: number): Promise<StoredAudit | null> {
    let best: StoredAudit | null = null;
    for (const a of this.audits.values()) {
      if (a.host !== host) continue;
      if (Date.now() - new Date(a.createdAt).getTime() > maxAgeMs) continue;
      if (!best || a.createdAt > best.createdAt) best = a;
    }
    return best;
  }

  async addWaitlist(e: WaitlistEntry): Promise<{ position: number; duplicate: boolean }> {
    const key = e.email.trim().toLowerCase();
    const existing = this.waitlist.get(key);
    if (existing) {
      return { position: [...this.waitlist.keys()].indexOf(key) + 1, duplicate: true };
    }
    this.waitlist.set(key, e);
    return { position: this.waitlist.size, duplicate: false };
  }

  async allWaitlist(): Promise<WaitlistEntry[]> {
    return [...this.waitlist.values()];
  }
}

/** Node-only persistence so a local run keeps its audits and its waitlist. */
export class FileStore extends MemoryStore {
  readonly name = 'file';
  private fs: any;
  private dir: string;

  constructor(dir: string, fs: any) {
    super();
    this.fs = fs;
    this.dir = dir;
    try { this.fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
    try {
      const rows = JSON.parse(this.fs.readFileSync(`${this.dir}/waitlist.json`, 'utf8')) as WaitlistEntry[];
      for (const e of rows) this.waitlist.set(e.email.trim().toLowerCase(), e);
    } catch { /* nothing stored yet */ }
  }

  async saveAudit(a: StoredAudit): Promise<void> {
    await super.saveAudit(a);
    try { this.fs.writeFileSync(`${this.dir}/audit-${a.id}.json`, JSON.stringify(a)); } catch { /* ignore */ }
  }

  async addWaitlist(e: WaitlistEntry) {
    const out = await super.addWaitlist(e);
    try {
      this.fs.writeFileSync(`${this.dir}/waitlist.json`, JSON.stringify([...this.waitlist.values()], null, 1));
    } catch { /* ignore */ }
    return out;
  }
}

let blobModuleRef: any = null;

export const blobStatus: { loaded: boolean; error?: string; env: boolean } = { loaded: false, env: false };

/** Set by the Vercel entry before the app module loads. */
export function setBlobModule(mod: any): void {
  blobModuleRef = mod;
  blobStatus.loaded = Boolean(mod);
  blobStatus.env = hasBlob();
}

export function makeStore(): Store {
  if (blobModuleRef && hasBlob()) return new BlobStore(blobModuleRef);
  const proc: any = (globalThis as any).process;
  if (proc?.getBuiltinModule) {
    try {
      const fs = proc.getBuiltinModule('node:fs');
      const dir = proc.env?.KRILLO_DATA_DIR || '/tmp/krillo-data';
      return new FileStore(dir, fs);
    } catch { /* fall through to memory */ }
  }
  return new MemoryStore();
}

/* ---------- Vercel Blob store (survives cold instances) ---------- */

function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16);
}

export class BlobStore extends MemoryStore {
  readonly name = 'blob';
  private mod: any;

  constructor(mod: any) {
    super();
    this.mod = mod;
  }

  private async readJson(path: string): Promise<any | null> {
    try {
      const hit = await this.mod.get(path, { access: 'private' });
      if (!hit) return null;
      const text = await new Response(hit.stream).text();
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  private async writeJson(path: string, value: unknown): Promise<void> {
    await this.mod.put(path, JSON.stringify(value), {
      access: 'private',
      addRandomSuffix: false,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
    });
  }

  async saveAudit(a: StoredAudit): Promise<void> {
    await super.saveAudit(a);
    const key = `audits/${a.host}/${a.createdAt}-${a.id}.json`;
    try {
      await Promise.all([
        this.writeJson(key, a),
        this.writeJson(`byid/${a.id}.json`, { key, host: a.host, createdAt: a.createdAt }),
      ]);
      await this.mod.del(`pending/${a.id}.json`);
    } catch (err) {
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      try { await this.writeJson(`pending/${a.id}.json`, { id: a.id, host: a.host, startedAt: a.createdAt, error: msg.slice(0, 300) }); } catch { /* ignore */ }
      throw err;
    }
  }

  async getAudit(id: string): Promise<StoredAudit | null> {
    const local = await super.getAudit(id);
    if (local) return local;
    const index = await this.readJson(`byid/${id}.json`);
    if (!index) return null;
    if (Date.now() - new Date(index.createdAt).getTime() > AUDIT_TTL) return null;
    const hit = await this.readJson(index.key);
    if (!hit) return null;
    await super.saveAudit(hit);
    return hit as StoredAudit;
  }

  async latestForHost(host: string, maxAgeMs: number): Promise<StoredAudit | null> {
    const local = await super.latestForHost(host, maxAgeMs);
    if (local) return local;
    try {
      const page = await this.mod.list({ prefix: `audits/${host}/`, limit: 20 });
      const blobs = [...(page.blobs ?? [])].sort((a: any, b: any) => b.pathname.localeCompare(a.pathname));
      const newest = blobs[0];
      if (!newest) return null;
      const hit = await this.readJson(newest.pathname);
      if (!hit) return null;
      if (Date.now() - new Date(hit.createdAt).getTime() > maxAgeMs) return null;
      await super.saveAudit(hit);
      return hit as StoredAudit;
    } catch {
      return null;
    }
  }

  async beginAudit(id: string, host: string, url: string): Promise<void> {
    try { await this.writeJson(`pending/${id}.json`, { id, host, url, startedAt: new Date().toISOString() }); } catch { /* best effort */ }
  }

  async getPending(id: string): Promise<{ host: string; startedAt: string; error?: string } | null> {
    const hit = await this.readJson(`pending/${id}.json`);
    return hit ? { host: hit.host, startedAt: hit.startedAt, error: hit.error } : null;
  }

  async addWaitlist(e: WaitlistEntry): Promise<{ position: number; duplicate: boolean }> {
    const out = await super.addWaitlist(e);
    const key = `waitlist/${fnv(e.email.trim().toLowerCase())}.json`;
    if (!out.duplicate) {
      try { await this.writeJson(key, e); } catch { /* best effort */ }
    }
    return out;
  }

  async putWaitlist(e: WaitlistEntry): Promise<void> {
    const key = `waitlist/${fnv(e.email.trim().toLowerCase())}.json`;
    try { await this.writeJson(key, e); } catch { /* best effort */ }
  }

  async allWaitlist(): Promise<WaitlistEntry[]> {
    try {
      const page = await this.mod.list({ prefix: 'waitlist/', limit: 1000 });
      const rows: WaitlistEntry[] = [];
      for (const b of page.blobs ?? []) {
        const hit = await this.readJson(b.pathname);
        if (hit) rows.push(hit);
      }
      if (rows.length) return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    } catch { /* fall through */ }
    return super.allWaitlist();
  }
}

export function hasBlob(): boolean {
  const proc: any = (globalThis as any).process;
  const env = proc?.env ?? {};
  return Boolean(env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN);
}

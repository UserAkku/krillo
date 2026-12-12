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
}

export interface Store {
  saveAudit(a: StoredAudit): Promise<void>;
  getAudit(id: string): Promise<StoredAudit | null>;
  latestForHost(host: string, maxAgeMs: number): Promise<StoredAudit | null>;
  addWaitlist(e: WaitlistEntry): Promise<{ position: number; duplicate: boolean }>;
  allWaitlist?(): Promise<WaitlistEntry[]>;
}

const AUDIT_TTL = 1000 * 60 * 60 * 6;
const MAX_AUDITS = 400;

export class MemoryStore implements Store {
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

export function makeStore(): Store {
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

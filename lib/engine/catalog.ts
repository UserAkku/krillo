import catalogJson from '@/schema/check-catalog.json';
import type { Pillar } from './types';

/**
 * The check catalogue, read from /schema/check-catalog.json.
 *
 * That file is the single list of checks the engine runs. The engine refuses to
 * record a result for a check that is not in it, and records "not measured" for
 * every catalogue check that produced no result, so the catalogue, the engine and
 * the report cannot disagree about what was checked.
 */
export interface CatalogEntry {
  id: string;
  version: number;
  pillar: Pillar;
  title: string;
  reads: string;
  proves: string;
  doesNotProve: string;
  deterministic: boolean;
}

export const ENGINE_VERSION: string = catalogJson.engineVersion;
export const CATALOG: CatalogEntry[] = catalogJson.checks as CatalogEntry[];
export const CATALOG_BY_ID: Map<string, CatalogEntry> = new Map(CATALOG.map((c) => [c.id, c]));

export function catalogFor(pillar: Pillar): CatalogEntry[] {
  return CATALOG.filter((c) => c.pillar === pillar);
}

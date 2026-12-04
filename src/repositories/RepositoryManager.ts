import type { IDataRepository, SupabaseConfig } from '../types/storage';
import { IndexedDBRepository } from './IndexedDBRepository';
import { SupabaseRepository } from './SupabaseRepository';

const SUPABASE_CONFIG_KEY = 'cadence_supabase_config';

export function loadSupabaseConfig(): SupabaseConfig {
  const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      return {
        url: parsed.url || envUrl,
        anonKey: parsed.anonKey || envKey,
        enabled: Boolean(parsed.enabled && (parsed.url || envUrl) && (parsed.anonKey || envKey)),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    url: envUrl,
    anonKey: envKey,
    enabled: false,
  };
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(cfg));
}

export async function createActiveRepository(): Promise<IDataRepository> {
  const cfg = loadSupabaseConfig();
  if (cfg.enabled && cfg.url && cfg.anonKey) {
    const supa = new SupabaseRepository(cfg.url, cfg.anonKey);
    await supa.init();
    return supa;
  }
  const idb = new IndexedDBRepository();
  await idb.init();
  return idb;
}

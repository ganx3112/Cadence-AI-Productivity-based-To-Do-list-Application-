import { isSupabaseConfigured } from '../services/supabase';
import type { IDataRepository } from '../types/storage';
import { IndexedDBRepository } from './IndexedDBRepository';
import { SupabaseRepository } from './SupabaseRepository';

export async function createActiveRepository(): Promise<IDataRepository> {
  if (isSupabaseConfigured) {
    const supa = new SupabaseRepository();
    await supa.init();
    return supa;
  }
  const idb = new IndexedDBRepository();
  await idb.init();
  return idb;
}

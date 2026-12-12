import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { resilientFetch } from '../services/resilientFetch';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export function isValidSupabaseProjectUrl(url: string): boolean {
  return url.startsWith('https://') && url.endsWith('.supabase.co');
}

export const isSupabaseConfigured = Boolean(
  rawSupabaseUrl &&
    rawSupabaseAnonKey &&
    isValidSupabaseProjectUrl(rawSupabaseUrl)
);

if (rawSupabaseUrl && !isValidSupabaseProjectUrl(rawSupabaseUrl)) {
  console.error(
    `[Supabase] Invalid VITE_SUPABASE_URL "${rawSupabaseUrl}". Expected https://<project>.supabase.co`
  );
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !Capacitor.isNativePlatform(),
      },
      global: {
        fetch: resilientFetch,
      },
    })
  : null;

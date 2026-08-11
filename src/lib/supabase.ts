import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';

function readRequiredEnvironmentVariable(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function createSupabaseServerClient(cookies: CookieMethodsServer) {
  return createServerClient(
    readRequiredEnvironmentVariable('NEXT_PUBLIC_SUPABASE_URL'),
    readRequiredEnvironmentVariable('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    { cookies },
  );
}

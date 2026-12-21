const POSTGRES_URL_PATTERN = /^\s*(?:export\s+)?[A-Z0-9_]+\s*=\s*["']?(postgres(?:ql)?:\/\/[^"'\s]+)/i;
const SUPABASE_DIRECT_HOST = /^db\.([a-z0-9]+)\.supabase\.co$/i;
const SUPABASE_POOLER_USER = /^[^.]+\.([a-z0-9]+)$/i;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function postgresUrlsFromEnvText(text: string): string[] {
  return text
    .split('\n')
    .map((line) => POSTGRES_URL_PATTERN.exec(line)?.[1])
    .filter((value): value is string => Boolean(value));
}

export function supabaseProjectRef(url: string): string | null {
  try {
    const parsed = new URL(url);
    const direct = SUPABASE_DIRECT_HOST.exec(parsed.hostname);
    if (direct) return direct[1].toLowerCase();
    if (!parsed.hostname.toLowerCase().endsWith('.supabase.com')) return null;
    return SUPABASE_POOLER_USER.exec(decodeURIComponent(parsed.username))?.[1].toLowerCase() ?? null;
  } catch {
    return null;
  }
}

export function databaseIdentity(url: string): { host: string; full: string } | null {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    const host = LOOPBACK_HOSTS.has(hostname) ? 'loopback' : hostname;
    const port = parsed.port || '5432';
    const database = parsed.pathname.replace(/\/+$/, '') || '/postgres';
    return { host, full: `${host}:${port}${database}` };
  } catch {
    return null;
  }
}

export function isKnownProductionDatabase(url: string, productionUrls: string[]): boolean {
  const target = databaseIdentity(url);
  if (target === null) return true;
  const targetRef = supabaseProjectRef(url);
  return productionUrls.some((productionUrl) => {
    const production = databaseIdentity(productionUrl);
    if (production === null) return false;
    const productionRef = supabaseProjectRef(productionUrl);
    if (targetRef !== null && productionRef !== null) return targetRef === productionRef;
    if (target.host === 'loopback' && production.host === 'loopback') {
      return target.full === production.full;
    }
    return production.host === target.host;
  });
}
